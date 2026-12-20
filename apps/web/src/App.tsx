import { useState, useEffect, useRef } from "react";
import type { DragEvent } from "react";
import {
  createRummyGame,
  drawCard,
  discardCard,
  declareWinner,
  performDrop,
  type RummyGameState,
  type RummyCard,
  type Rank,
} from "@card-platform/game-rummy";

// Type declaration for Google Identity Services
declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          renderButton: (element: HTMLElement | null, options: any) => void;
          disableAutoSelect: () => void;
          revoke: (email: string, callback: () => void) => void;
        };
      };
    };
  }
}

// Dynamically import socket.io-client to avoid SSR issues
let io: any;
if (typeof window !== "undefined") {
  io = (await import("socket.io-client")).default;
}

type Suit = "hearts" | "diamonds" | "clubs" | "spades";

const SUIT_SYMBOL: Record<Suit, string> = {
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
  spades: "♠",
};

const SUIT_COLOR: Record<Suit, string> = {
  hearts: "red",
  diamonds: "red",
  clubs: "black",
  spades: "black",
};

// ICE servers shared by every peer connection
const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  // Free TURN servers for internet play (testing only - may be unreliable)
  { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:3478", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:3478?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
];

// ---- Persistence helpers (survive page reloads) ----
const PROFILE_KEY = "rummy.profile";
const SESSION_KEY = "rummy.session";

const readJSON = (key: string): any => {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeJSON = (key: string, value: any) => {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    /* storage unavailable */
  }
};

// ---- Room networking (lives in App so it survives screen changes) ----

interface RoomPlayer {
  socketId: string;
  name: string;
}

interface RoomState {
  players: RoomPlayer[];
  maxPlayers: number;
}

function useRoomNetwork({
  roomId,
  playerName,
  maxPlayers,
  active,
  onGameStart,
  onGameMessage,
}: {
  roomId: string | null;
  playerName: string;
  maxPlayers: number;
  active: boolean;
  onGameStart: () => void;
  onGameMessage?: (data: any, fromSocketId: string) => void;
}) {
  const [roomState, setRoomState] = useState<RoomState>({ players: [], maxPlayers });
  const [isHost, setIsHost] = useState(false);
  const [openPeers, setOpenPeers] = useState(0);
  const [roomStatus, setRoomStatus] = useState("");
  const [mySocketId, setMySocketId] = useState("");

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const channelsRef = useRef<Map<string, RTCDataChannel>>(new Map());
  const onGameStartRef = useRef(onGameStart);
  onGameStartRef.current = onGameStart;
  const onGameMessageRef = useRef(onGameMessage);
  onGameMessageRef.current = onGameMessage;

  useEffect(() => {
    if (!active || !roomId || !io) return;

    const socket = io(import.meta.env.VITE_SIGNALING_URL || window.location.origin, {
      transports: ["websocket"],
    });
    const peers = peersRef.current;
    const channels = channelsRef.current;

    const refreshOpen = () =>
      setOpenPeers([...channels.values()].filter((c) => c.readyState === "open").length);

    const wireChannel = (dc: RTCDataChannel, socketId: string) => {
      channels.set(socketId, dc);
      dc.onopen = () => {
        console.log("DataChannel opened with", socketId);
        refreshOpen();
      };
      dc.onclose = () => {
        console.log("DataChannel closed with", socketId);
        refreshOpen();
      };
      dc.onerror = (error) => console.error("DataChannel error:", error);
      dc.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "game-start") {
            console.log("Host started the game - joining table");
            onGameStartRef.current();
          } else if (onGameMessageRef.current) {
            onGameMessageRef.current(data, socketId);
          } else {
            console.log("Game message:", data.type, data);
          }
        } catch (e) {
          console.error("Failed to parse game message:", e);
        }
      };
    };

    const connectToPeer = async (socketId: string, initiator: boolean) => {
      try {
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        peers.set(socketId, pc);

        if (initiator) {
          const dc = pc.createDataChannel("game-state", { ordered: true, maxRetransmits: 3 });
          wireChannel(dc, socketId);
        }

        pc.ondatachannel = (event: RTCDataChannelEvent) => {
          wireChannel(event.channel, socketId);
        };

        pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
          if (event.candidate) {
            socket.emit("signal", socketId, { type: "ice-candidate", candidate: event.candidate });
          }
        };

        pc.onconnectionstatechange = () => {
          console.log(`Connection state with ${socketId}:`, pc.connectionState);
        };

        if (initiator) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("signal", socketId, { type: "offer", sdp: offer.sdp });
          console.log("Sent offer to", socketId);
        }
      } catch (error) {
        console.error("Failed to create peer connection:", error);
      }
    };

    // ICE candidates can arrive before the remote description - queue them
    const pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
    const flushCandidates = async (conn: RTCPeerConnection, socketId: string) => {
      const list = pendingCandidates.get(socketId) ?? [];
      pendingCandidates.delete(socketId);
      for (const cand of list) {
        try {
          await conn.addIceCandidate(cand);
        } catch (e) {
          console.error("Error adding queued ICE candidate:", e);
        }
      }
    };

    const handleIncomingSignal = async (fromId: string, signal: any) => {
      let pc = peers.get(fromId);
      if (!pc) {
        await connectToPeer(fromId, false);
        pc = peers.get(fromId);
      }
      if (!pc) return;

      try {
        if (signal.type === "offer") {
          await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
          await flushCandidates(pc, fromId);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("signal", fromId, { type: "answer", sdp: answer.sdp });
          console.log("Sent answer to", fromId);
        } else if (signal.type === "answer") {
          await pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
          await flushCandidates(pc, fromId);
          console.log("Received answer from", fromId);
        } else if (signal.type === "ice-candidate" && signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(signal.candidate);
          } else {
            const list = pendingCandidates.get(fromId) ?? [];
            list.push(signal.candidate);
            pendingCandidates.set(fromId, list);
          }
        }
      } catch (e) {
        console.error("Signal handling error:", e);
      }
    };

    socket.on("connect", () => {
      console.log("Connected to signaling server:", socket.id);
      setMySocketId(socket.id);
      socket.emit("join-room", roomId, playerName, maxPlayers);
    });

    socket.on("room-state", (state: RoomState) => {
      console.log("Room state:", state);
      setRoomState(state);
      const amHost = state.players[0]?.socketId === socket.id;
      setIsHost(amHost);

      if (amHost) {
        // Host connects to every other player
        state.players.slice(1).forEach((p) => {
          if (!peers.has(p.socketId)) connectToPeer(p.socketId, true);
        });
      } else {
        // Guests connect only to the host
        const host = state.players[0];
        if (host && !peers.has(host.socketId)) connectToPeer(host.socketId, false);
      }
    });

    socket.on("room-full", () => {
      setRoomStatus("This room is full - try another room.");
    });

    socket.on("signal", handleIncomingSignal);

    socket.on("player-left", (data: any) => {
      console.log("Player left:", data);
      const pc = peers.get(data.socketId);
      if (pc) pc.close();
      peers.delete(data.socketId);
      channels.delete(data.socketId);
      refreshOpen();
    });

    socket.on("disconnect", () => {
      console.log("Disconnected from signaling server");
      peers.forEach((pc) => pc.close());
      peers.clear();
      channels.clear();
      setOpenPeers(0);
    });

    return () => {
      socket.disconnect();
      peers.forEach((pc) => pc.close());
      peers.clear();
      channels.clear();
      setOpenPeers(0);
    };
  }, [active, roomId, playerName, maxPlayers]);

  const sendGameMessage = (message: any) => {
    channelsRef.current.forEach((dc) => {
      if (dc.readyState === "open") {
        dc.send(JSON.stringify(message));
      }
    });
  };

  const sendToPeer = (socketId: string, message: any) => {
    const dc = channelsRef.current.get(socketId);
    if (dc && dc.readyState === "open") {
      dc.send(JSON.stringify(message));
    }
  };

  return { roomState, isHost, openPeers, roomStatus, sendGameMessage, sendToPeer, mySocketId };
}

type RoomNetwork = ReturnType<typeof useRoomNetwork>;

// ---- Game session: host-authoritative rummy over the DataChannel ----

interface WirePlayer {
  id: string;
  name: string;
  handCount: number;
}

interface WireState {
  gameId: string;
  players: WirePlayer[];
  yourHand: RummyCard[];
  wildRank: Rank;
  drawPileCount: number;
  discardTop: RummyCard | null;
  currentPlayerId: string;
  phase: "draw" | "discard" | "finished";
  turnNumber: number;
  winnerId: string | null;
  invalidDeclarations: { playerId: string; turnNumber: number; penalty: number; reason: string }[];
}

const cardIdOf = (card: RummyCard): string => (card.kind === "standard" ? card.card.id : card.id);

/** Builds the slice of game state a single player is allowed to see */
function buildWireState(game: RummyGameState, viewerId: string): WireState {
  const viewer = game.players.find((p) => p.id === viewerId);
  return {
    gameId: game.gameId,
    players: game.players.map((p) => ({ id: p.id, name: p.name, handCount: p.hand.length })),
    yourHand: viewer?.hand ?? [],
    wildRank: game.wildRank,
    drawPileCount: game.drawPile.length,
    discardTop: game.discardPile[game.discardPile.length - 1] ?? null,
    currentPlayerId: game.players[game.currentPlayerIndex]?.id ?? "",
    phase: game.phase,
    turnNumber: game.turnNumber,
    winnerId: game.winnerId,
    invalidDeclarations: game.invalidDeclarations,
  };
}

function useGameSession({
  network,
  isHost,
  roomState,
  active,
  started,
}: {
  network: RoomNetwork;
  isHost: boolean;
  roomState: RoomState;
  active: boolean;
  started: boolean;
}) {
  const [gameState, setGameState] = useState<WireState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gameRef = useRef<RummyGameState | null>(null);
  const myId = network.mySocketId;
  const myIdRef = useRef(myId);
  myIdRef.current = myId;

  const broadcastState = () => {
    const game = gameRef.current;
    if (!game) return;
    setGameState(buildWireState(game, myIdRef.current));
    game.players.forEach((p) => {
      if (p.id !== myIdRef.current) {
        network.sendToPeer(p.id, { type: "game-state", state: buildWireState(game, p.id) });
      }
    });
  };
  const broadcastRef = useRef(broadcastState);
  broadcastRef.current = broadcastState;

  const applyAction = (playerId: string, action: any) => {
    const game = gameRef.current;
    if (!game) return;
    try {
      let next = game;
      if (action.type === "draw") next = drawCard(game, playerId, action.source);
      else if (action.type === "discard") next = discardCard(game, playerId, action.cardId);
      else if (action.type === "declare") next = declareWinner(game, playerId);
      else if (action.type === "drop") next = performDrop(game, playerId, game.rules);
      gameRef.current = next;
      setError(null);
      broadcastRef.current();
    } catch (e: any) {
      const message = e instanceof Error ? e.message : "Invalid move";
      if (playerId === myIdRef.current) setError(message);
      else network.sendToPeer(playerId, { type: "action-error", message });
    }
  };
  const applyActionRef = useRef(applyAction);
  applyActionRef.current = applyAction;

  // Host creates the round once the table opens
  useEffect(() => {
    if (!active || !isHost || !started) return;
    if (gameRef.current) return;
    if (roomState.players.length < 2) return;
    gameRef.current = createRummyGame(
      roomState.players.map((p) => ({ id: p.socketId, name: p.name }))
    );
    broadcastRef.current();
  }, [active, isHost, started, roomState.players.length]);

  // Leaving the room/table clears the hosted round
  useEffect(() => {
    if (active) return;
    gameRef.current = null;
    setGameState(null);
    setError(null);
  }, [active]);

  const handleMessage = (data: any, fromSocketId: string) => {
    if (data.type === "game-state") {
      setGameState(data.state);
    } else if (data.type === "action" && isHost) {
      applyActionRef.current(fromSocketId, data.action);
    } else if (data.type === "action-error") {
      setError(data.message);
    }
  };

  const sendAction = (action: any) => {
    if (!myId) return;
    const hostId = roomState.players[0]?.socketId;
    if (isHost || !hostId) {
      applyActionRef.current(myId, action);
    } else {
      network.sendToPeer(hostId, { type: "action", action });
    }
  };

  return { gameState, error, myId, handleMessage, sendAction };
}

/** A single playing card */
function PlayingCard({
  rank,
  suit,
  faceDown = false,
  drawn = false,
}: {
  rank: string;
  suit: Suit;
  faceDown?: boolean;
  drawn?: boolean;
}) {
  if (faceDown) {
    return <div className="card card-back" />;
  }

  const red = SUIT_COLOR[suit] === "red";
  return (
    <div className={`card card-face${red ? " red" : ""}${drawn ? " drawn" : ""}`}>
      <div className="card-corner">
        <span>{rank}</span>
        <span className="cs">{SUIT_SYMBOL[suit]}</span>
      </div>
      <div className="card-suit-big">{SUIT_SYMBOL[suit]}</div>
    </div>
  );
}

interface OpenRoomInfo {
  roomId: string;
  players: number;
  maxPlayers: number;
  host: string;
}

/** Lists rooms currently open on the local network (via the signaling server) */
function OpenRooms({ onJoin }: { onJoin: (roomId: string) => void }) {
  const [rooms, setRooms] = useState<OpenRoomInfo[]>([]);
  const [serverOnline, setServerOnline] = useState(false);

  useEffect(() => {
    if (!io) return;
    const socket = io(import.meta.env.VITE_SIGNALING_URL || window.location.origin, {
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      setServerOnline(true);
      socket.emit("list-rooms", (list: OpenRoomInfo[]) => setRooms(list));
    });
    socket.on("rooms-updated", (list: OpenRoomInfo[]) => setRooms(list));
    socket.on("disconnect", () => setServerOnline(false));

    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <div className="panel" style={{ maxWidth: 880, width: "100%", marginTop: 18, animationDelay: "0.16s" }}>
      <h2 className="panel-title">
        Open Rooms on This Network
        <span className={`status-pill ${serverOnline ? "online" : "waiting"}`} style={{ marginLeft: 12, padding: "3px 10px", fontSize: 11, textTransform: "none", letterSpacing: 0 }}>
          <span className="dot" /> {serverOnline ? "Live" : "Server offline"}
        </span>
      </h2>
      {!serverOnline ? (
        <p style={{ color: "var(--muted)", fontSize: 13.5, margin: 0 }}>
          Start the signaling server to see open rooms: <b>node packages/networking/signaling.js</b>
        </p>
      ) : rooms.length === 0 ? (
        <p style={{ color: "var(--muted)", fontSize: 13.5, margin: 0 }}>
          No rooms open yet - create one and it will appear here instantly.
        </p>
      ) : (
        rooms.map((room) => (
          <div key={room.roomId} className="meld" style={{ padding: "10px 14px" }}>
            <span style={{ fontFamily: "var(--font-mono)", letterSpacing: 3, color: "var(--gold-300)", fontWeight: 700 }}>
              {room.roomId}
            </span>
            <span style={{ color: "var(--cream-dim)", fontSize: 12.5 }}>
              {room.host} · {room.players}/{room.maxPlayers} players
            </span>
            <button
              className="btn btn-secondary"
              style={{ padding: "6px 16px", fontSize: 12.5 }}
              onClick={() => onJoin(room.roomId)}
              disabled={room.players >= room.maxPlayers}
            >
              {room.players >= room.maxPlayers ? "Full" : "Join"}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

/** Game Lobby Component */
function GameLobby({
  networkManager,
  onRoomCreated,
  onRoomJoined,
}: {
  networkManager: any;
  onRoomCreated?: (roomId: string, maxPlayers: number) => void;
  onRoomJoined?: (roomId: string) => void;
}) {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState<string>(() => readJSON(PROFILE_KEY)?.name ?? "Player");
  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [isGoogleSignedIn, setIsGoogleSignedIn] = useState<boolean>(() => !!readJSON(PROFILE_KEY)?.signedIn);
  const [googleUser, setGoogleUser] = useState<any>(() => readJSON(PROFILE_KEY)?.user ?? null);
  const [roomStatus, setRoomStatus] = useState<string>("");
  const [googleLoading, setGoogleLoading] = useState(true);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    return;
  }, [networkManager]);

  // Persist profile so a reload keeps your name and sign-in
  useEffect(() => {
    writeJSON(PROFILE_KEY, { name: playerName, signedIn: isGoogleSignedIn, user: googleUser });
  }, [playerName, isGoogleSignedIn, googleUser]);

  // Load Google Identity Services library
  useEffect(() => {
    if (!clientId || clientId === "YOUR_GOOGLE_CLIENT_ID") {
      setGoogleLoading(false);
      setGoogleError("Please configure VITE_GOOGLE_CLIENT_ID in .env file");
      return;
    }

    if (typeof window !== "undefined" && !window.google) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        initializeGoogleSignIn();
        setGoogleLoading(false);
      };
      script.onerror = () => {
        setGoogleLoading(false);
        setGoogleError("Failed to load Google Identity Services");
      };
      document.head.appendChild(script);
    } else if (window.google) {
      initializeGoogleSignIn();
      setGoogleLoading(false);
    } else {
      setGoogleLoading(false);
    }
  }, [clientId]);

  const initializeGoogleSignIn = () => {
    if (!window.google?.accounts?.id) return;

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        prompt_parent_id: 'google-signin-button',
        prompt: 'select'
      });

      const buttonElement = document.getElementById('google-signin-button');
      if (buttonElement && !buttonElement.hasChildNodes()) {
        window.google.accounts.id.renderButton(
          buttonElement,
          { theme: "outline", size: "large", width: "auto" }
        );
      }
    } catch (error) {
      setGoogleError("Failed to initialize Google Sign-In");
      console.error("Google Sign-In initialization error:", error);
    }
  };

  const handleGoogleCredentialResponse = async (response: any) => {
    try {
      const credential = response.credential;
      const base64Url = credential.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));

      setPlayerName(payload.name || "Player");
      setGoogleUser({
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
        givenName: payload.given_name,
        familyName: payload.family_name
      });
      setIsGoogleSignedIn(true);
    } catch (error) {
      console.error("Google sign-in error:", error);
      setRoomStatus("Google sign-in failed. Please try again.");
    }
  };

  const handleGoogleSignOut = () => {
    if (window.google?.accounts?.id) {
      const email = googleUser?.email || "";
      window.google.accounts.id.revoke(email, () => {});
    }
    setPlayerName("Player");
    setGoogleUser(null);
    setIsGoogleSignedIn(false);
  };

  const createRoom = () => {
    if (!isGoogleSignedIn) {
      setRoomStatus("Please sign in with Google first");
      return;
    }
    if (!playerName.trim()) return;
    const code = crypto.randomUUID()!.substring(0, 8).toUpperCase();
    setRoomId(code);
    setRoomStatus(`Room created: ${code}. Share this code with friends.`);
    onRoomCreated?.(code, maxPlayers);
  };

  const joinRoom = (code: string) => {
    const normalized = code.trim().toUpperCase();
    if (!playerName.trim()) {
      setRoomStatus("Please enter your name first");
      return;
    }
    if (!normalized) {
      setRoomStatus("Please enter a room code");
      return;
    }
    setRoomId(normalized);
    setRoomStatus(`Joining room ${normalized}...`);
    onRoomJoined?.(normalized);
  };

  return (
    <div className="screen">
      <div className="brand">
        <h1 className="brand-title">Indian Rummy</h1>
        <p className="brand-sub">The Classic Card Clash</p>
        <div className="brand-suits">
          <span className="suit-red">♥</span>
          <span className="suit-black" style={{ color: "#e8e3d5" }}>♠</span>
          <span style={{ color: "#d64545" }}>♦</span>
          <span style={{ color: "#e8e3d5" }}>♣</span>
        </div>
      </div>

      <div className="signin-row">
        {googleLoading ? (
          <div className="signin-hint">Loading Google Sign-In…</div>
        ) : googleError ? (
          <div className="signin-error">{googleError}</div>
        ) : isGoogleSignedIn ? (
          <>
            {googleUser?.picture && <img className="signin-avatar" src={googleUser.picture} alt="Profile" />}
            <div className="signin-info">
              <div className="signin-name">{playerName}</div>
              <div className="signin-email">{googleUser?.email}</div>
            </div>
            <button className="btn btn-ghost" onClick={handleGoogleSignOut}>
              Sign Out
            </button>
          </>
        ) : (
          <div id="google-signin-button" />
        )}
      </div>

      {roomStatus && (
        <p style={{ color: "var(--gold-300)", marginBottom: 18, fontWeight: 600 }}>{roomStatus}</p>
      )}

      <div className="panel-grid">
        <div className="panel">
          <h2 className="panel-title">Your Profile</h2>
          <div className="field">
            <label className="field-label">Display Name</label>
            <input
              className="input"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter your name"
              maxLength={18}
              disabled={!isGoogleSignedIn}
            />
          </div>
          <div className="field">
            <label className="field-label">Table Size</label>
            <select
              className="input"
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              disabled={!isGoogleSignedIn}
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} players
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary btn-block btn-lg" onClick={createRoom} disabled={!isGoogleSignedIn || !playerName.trim()}>
            {isGoogleSignedIn ? "✦ Create Private Room" : "🔒 Sign in to Create Room"}
          </button>
          <p style={{ color: "var(--muted)", fontSize: 12.5, marginTop: 12, textAlign: "center" }}>
            {isGoogleSignedIn
              ? "You become the host and can invite 1-5 friends."
              : "Sign in with Google above to create a room."}
          </p>
        </div>

        <div className="panel" style={{ animationDelay: "0.08s" }}>
          <h2 className="panel-title">Join a Room</h2>
          <div className="field">
            <label className="field-label">Room Code</label>
            <input
              className="input input-code"
              value={roomId ?? ""}
              onChange={(e) => setRoomId((e.target.value ?? "").toString())}
              onKeyDown={(e) => {
                if (e.key === "Enter") joinRoom((roomId ?? "").toUpperCase());
              }}
              placeholder="ABC12345"
              maxLength={8}
            />
          </div>
          <button className="btn btn-secondary btn-block btn-lg" onClick={() => joinRoom(roomId ?? "")}>
            → Join Room
          </button>
          <p style={{ color: "var(--muted)", fontSize: 12.5, marginTop: 12, textAlign: "center" }}>
            Ask your friend for their 8-character room code.
          </p>
        </div>
      </div>

      <OpenRooms onJoin={joinRoom} />

      <div className="feature-row">
        <span className="chip"><b>●</b> Local Wi-Fi Multiplayer</span>
        <span className="chip"><b>●</b> Room Codes</span>
        <span className="chip"><b>●</b> Offline Play After Login</span>
        <span className="chip"><b>●</b> Indian Rummy Rules</span>
      </div>
    </div>
  );
}

/** Room Waiting Component - presentational, network lives in App */
function RoomWaiting({
  roomId,
  onStartGame,
  onCancel,
  network,
}: {
  roomId: string;
  onStartGame: () => void;
  onCancel: () => void;
  network: RoomNetwork;
}) {
  const { roomState, isHost, openPeers, roomStatus, sendGameMessage } = network;
  const [copied, setCopied] = useState(false);

  const seats = Array.from({ length: roomState.maxPlayers }, (_, i) => roomState.players[i] ?? null);
  const allConnected = roomState.players.length >= 2 && openPeers >= roomState.players.length - 1;

  const handleStartGame = () => {
    sendGameMessage({
      type: "game-start",
      roomId,
      wildRank: "K",
      currentPlayerIndex: 0,
      phase: "draw",
      turnNumber: 1,
      players: roomState.players.map((p, i) => ({
        id: p.socketId,
        name: p.name,
        isHost: i === 0,
      })),
    });
    onStartGame();
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="screen">
      <div className="room-head">
        <h2 className="brand-title" style={{ fontSize: "clamp(26px, 4vw, 38px)" }}>Room Ready</h2>
        <p style={{ color: "var(--muted)", margin: "8px 0 0", fontSize: 13.5, letterSpacing: 1 }}>
          Share this code with your friends
        </p>
        <div className="room-code">
          <span className="room-code-text">{roomId}</span>
          <button className="copy-btn" onClick={copyRoomCode}>
            {copied ? "Copied ✓" : "Copy"}
          </button>
        </div>
      </div>

      <div className="seat-row">
        {seats.map((p, i) => (
          <div key={i} className={`seat${p ? " filled" : ""}`}>
            <div className={`seat-avatar${p ? "" : " empty"}`}>
              {p ? p.name.charAt(0).toUpperCase() : "?"}
            </div>
            <div className="seat-name">{p ? p.name : "Empty Seat"}</div>
            <div className="seat-tag">
              {p ? (i === 0 ? "Host" : `Player ${i + 1}`) : `Seat ${i + 1}`}
            </div>
          </div>
        ))}
      </div>

      <div style={{ textAlign: "center", margin: "6px 0 18px" }}>
        {openPeers > 0 ? (
          <span className="status-pill online"><span className="dot" /> {openPeers} peer{openPeers > 1 ? "s" : ""} connected via WebRTC</span>
        ) : (
          <span className="status-pill waiting"><span className="dot" /> Waiting for players</span>
        )}
      </div>

      {roomStatus && <p style={{ color: "#ff8a8a", textAlign: "center", marginBottom: 12 }}>{roomStatus}</p>}

      <div className="room-meta">
        <span>Wild Rank: <b>K</b></span>
        <span>Players: <b>{roomState.players.length} / {roomState.maxPlayers}</b></span>
        <span>Role: <b>{isHost ? "Host" : "Guest"}</b></span>
      </div>

      <div className="room-actions">
        {isHost ? (
          <button className="btn btn-primary btn-lg" onClick={handleStartGame} disabled={!allConnected}>
            ♠ Start Game {allConnected ? `(${roomState.players.length} players)` : "(waiting for connections)"}
          </button>
        ) : (
          <span className="status-pill waiting"><span className="dot" /> Waiting for host to start…</span>
        )}
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>

      {openPeers === 0 && (
        <div className="conn-hint">
          Establishing peer connections…<br />
          Make sure the signaling server is running on <b>localhost:3000</b>
        </div>
      )}
    </div>
  );
}

// ---- Interactive table hand ----

interface HandCard {
  id: string;
  rank: string;
  suit: Suit;
}

const MAX_GROUPS = 6;

const RANK_VALUE: Record<string, number> = {
  A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13,
};

const cardPoints = (rank: string, wildRank: string): number => {
  if (rank === wildRank) return 0; // wild rank counts 0
  if (rank === "A" || rank === "J" || rank === "Q" || rank === "K") return 10;
  return Number(rank);
};

/** Converts an engine card to the shape used by meld detection */
const toMeldCard = (card: RummyCard, wildRank: Rank): HandCard =>
  card.kind === "standard"
    ? { id: card.card.id, rank: card.card.rank, suit: card.card.suit }
    : { id: card.id, rank: wildRank, suit: "spades" };

/** Detects whether a group of cards forms a valid Set or Sequence */
function detectMeld(cards: HandCard[], wildRank: string): "Set" | "Sequence" | null {
  if (cards.length < 3) return null;
  const naturals = cards.filter((c) => c.rank !== wildRank);
  const wilds = cards.length - naturals.length;
  const first = naturals[0];
  if (!first) return null;

  // Set: same rank, distinct suits
  if (naturals.every((c) => c.rank === first.rank)) {
    const suits = new Set(naturals.map((c) => c.suit));
    if (suits.size === naturals.length) return "Set";
  }

  // Sequence: same suit, consecutive (wilds fill the gaps)
  if (naturals.every((c) => c.suit === first.suit)) {
    const values = [...new Set(naturals.map((c) => RANK_VALUE[c.rank]!))].sort((a, b) => a - b);
    const lo = values[0]!;
    const hi = values[values.length - 1]!;
    const missing = hi - lo + 1 - values.length;
    if (missing <= wilds) return "Sequence";
  }

  return null;
}

/** Renders any rummy card (standard or printed joker) */
function RummyCardView({ card }: { card: RummyCard }) {
  if (card.kind === "printed-joker") {
    return (
      <div className="card card-face card-joker">
        <div className="card-corner">
          <span>J</span>
          <span className="cs">★</span>
        </div>
        <div className="card-suit-big">🃏</div>
      </div>
    );
  }
  return <PlayingCard rank={card.card.rank} suit={card.card.suit} />;
}

/** Game Table Component - live host-authoritative round */
function GameTable({
  onLeave,
  gameState,
  error,
  myId,
  onDraw,
  onDiscard,
  onDeclare,
  onDrop,
}: {
  onLeave: () => void;
  gameState: WireState | null;
  error: string | null;
  myId: string;
  onDraw: (source: "stock" | "discard") => void;
  onDiscard: (cardId: string) => void;
  onDeclare: () => void;
  onDrop: () => void;
}) {
  const [groups, setGroups] = useState<{ id: number; cardIds: string[] }[]>([{ id: 0, cardIds: [] }]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragOverGroup, setDragOverGroup] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const nextGroupId = useRef(1);

  const hand = gameState?.yourHand ?? [];
  const handIds = hand.map(cardIdOf);
  const wildRank = gameState?.wildRank ?? "K";

  // Re-sync groups whenever the hand changes (draw / discard / new round)
  useEffect(() => {
    const ids = new Set(handIds);
    setGroups((prev) => {
      const cleaned = prev.map((g) => ({ ...g, cardIds: g.cardIds.filter((id) => ids.has(id)) }));
      const grouped = new Set(cleaned.flatMap((g) => g.cardIds));
      const ungrouped = [...ids].filter((id) => !grouped.has(id));
      return cleaned
        .map((g, i) => (i === 0 ? { ...g, cardIds: [...g.cardIds, ...ungrouped] } : g))
        .filter((g, i) => i === 0 || g.cardIds.length > 0);
    });
    setSelected((prev) => new Set([...prev].filter((id) => ids.has(id))));
  }, [gameState?.yourHand]);

  const cardsOf = (ids: string[]) =>
    ids
      .filter((id) => handIds.includes(id))
      .map((id) => hand.find((c) => cardIdOf(c) === id)!)
      .filter(Boolean);

  const groupInfo = (ids: string[]) => {
    const cards = cardsOf(ids);
    const meld = detectMeld(cards.map((c) => toMeldCard(c, wildRank)), wildRank);
    const pts = meld
      ? 0
      : cards.reduce((sum, c) => sum + (c.kind === "standard" ? cardPoints(c.card.rank, wildRank) : 0), 0);
    return { cards, meld, pts };
  };

  const meldGroupCount = groups.filter((g) => g.id !== 0).length;
  const handPoints = groups.reduce((total, g) => total + groupInfo(g.cardIds).pts, 0);

  const isMyTurn = gameState ? gameState.currentPlayerId === myId : false;
  const phase = gameState?.phase ?? "draw";
  const finished = phase === "finished";
  const canDraw = isMyTurn && phase === "draw" && !finished;
  const canDiscard = isMyTurn && phase === "discard" && selected.size === 1;
  const canDeclare = isMyTurn && phase === "draw" && hand.length === 13;
  const canDrop = isMyTurn && !finished;

  const opponents = gameState?.players.filter((p) => p.id !== myId) ?? [];
  const currentName = gameState?.players.find((p) => p.id === gameState.currentPlayerId)?.name ?? "…";
  const winnerName = gameState?.players.find((p) => p.id === gameState.winnerId)?.name;

  const handleDiscard = () => {
    if (selected.size !== 1) {
      setNotice("Select exactly one card to discard");
      return;
    }
    onDiscard([...selected][0]!);
    setSelected(new Set());
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setNotice("");
  };

  const moveCards = (ids: string[], targetGroupId: number) => {
    setGroups((prev) => {
      const cleaned = prev.map((g) => ({ ...g, cardIds: g.cardIds.filter((id) => !ids.includes(id)) }));
      const target = cleaned.find((g) => g.id === targetGroupId);
      if (target) {
        ids.forEach((id) => {
          if (!target.cardIds.includes(id)) target.cardIds.push(id);
        });
      }
      return cleaned.filter((g) => g.id === 0 || g.cardIds.length > 0);
    });
    setSelected(new Set());
    setNotice("");
  };

  const groupSelected = () => {
    if (selected.size === 0) {
      setNotice("Select cards first (click them)");
      return;
    }
    if (meldGroupCount >= MAX_GROUPS) {
      setNotice(`Maximum ${MAX_GROUPS} groups reached`);
      return;
    }
    const ids = [...selected];
    const id = nextGroupId.current++;
    setGroups((prev) => {
      const cleaned = prev.map((g) => ({ ...g, cardIds: g.cardIds.filter((cid) => !ids.includes(cid)) }));
      return [...cleaned.filter((g) => g.id === 0 || g.cardIds.length > 0), { id, cardIds: ids }];
    });
    setSelected(new Set());
    setNotice("");
  };

  const onDragStart = (e: DragEvent<HTMLDivElement>, id: string) => {
    const ids = selected.has(id) ? [...selected] : [id];
    if (!selected.has(id)) setSelected(new Set([id]));
    e.dataTransfer.setData("text/plain", JSON.stringify(ids));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleCardDrop = (e: DragEvent<HTMLDivElement>, groupId: number) => {
    e.preventDefault();
    setDragOverGroup(null);
    try {
      const ids = JSON.parse(e.dataTransfer.getData("text/plain"));
      if (Array.isArray(ids) && ids.length) moveCards(ids, groupId);
    } catch {
      /* malformed drag payload */
    }
  };

  return (
    <div className="screen-wide app-shell" style={{ padding: 20 }}>
      <div className="table-layout">
        {/* Table */}
        <div className="felt">
          <div className="seat-top">
            {opponents.map((p) => (
              <div key={p.id} className={`seat-mini${gameState?.currentPlayerId === p.id ? " active" : ""}`}>
                <div className="seat-avatar">{p.name.charAt(0).toUpperCase()}</div>
                <div>
                  <div className="seat-name" style={{ fontSize: 13 }}>{p.name}</div>
                  <div className="seat-tag">{p.handCount} cards</div>
                </div>
              </div>
            ))}
          </div>

          <div className="table-center">
            <div className="pile">
              <div className="pile-stack">
                <PlayingCard rank="" suit="spades" faceDown />
                <PlayingCard rank="" suit="spades" faceDown />
                <PlayingCard rank="" suit="spades" faceDown />
                <PlayingCard rank="" suit="spades" faceDown />
              </div>
              <span className="pile-label">Stock · {gameState?.drawPileCount ?? 0}</span>
            </div>

            <div className="pile">
              {gameState?.discardTop ? (
                <RummyCardView card={gameState.discardTop} />
              ) : (
                <div className="card card-face" style={{ opacity: 0.3 }} />
              )}
              <span className="pile-label">Discard</span>
            </div>

            <div className="pile">
              <PlayingCard rank={wildRank} suit="hearts" />
              <span className="pile-label">Wild · {wildRank}</span>
            </div>
          </div>

          <div className="groups-toolbar">
            <span className="groups-count">Groups {meldGroupCount}/{MAX_GROUPS}</span>
            <span className="groups-count">{selected.size} selected</span>
            <button className="btn btn-secondary" onClick={groupSelected}>＋ Group Selected</button>
            <button className="btn btn-ghost" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
          {notice && <div className="group-notice">{notice}</div>}

          <div className="groups-area">
            {groups.map((g) => {
              const { cards, meld, pts } = groupInfo(g.cardIds);
              return (
                <div
                  key={g.id}
                  className={`group-box${dragOverGroup === g.id ? " dragover" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverGroup(g.id);
                  }}
                  onDragLeave={() => setDragOverGroup((cur) => (cur === g.id ? null : cur))}
                  onDrop={(e) => handleCardDrop(e, g.id)}
                >
                  <div className="group-head">
                    <span className="group-name">
                      {g.id === 0 ? "Hand" : `Group ${g.id}`} · {cards.length} cards
                    </span>
                    {meld && <span className="meld-badge good">✓ {meld}</span>}
                    {!meld && g.id !== 0 && <span className="meld-badge points">{pts} pts</span>}
                  </div>
                  <div className="group-cards">
                    {cards.map((c) => (
                      <div
                        key={cardIdOf(c)}
                        className={`hand-card${selected.has(cardIdOf(c)) ? " selected" : ""}`}
                        draggable
                        onDragStart={(e) => onDragStart(e, cardIdOf(c))}
                        onClick={() => toggleSelect(cardIdOf(c))}
                      >
                        <RummyCardView card={c} />
                      </div>
                    ))}
                    {cards.length === 0 && (
                      <span style={{ color: "var(--muted)", fontSize: 12.5 }}>
                        {gameState ? "Drop cards here…" : "Waiting for the game to start…"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="seat-bottom">
            <div className="turn-banner">
              {finished
                ? winnerName ? `🏆 ${winnerName} wins the round` : "Round over"
                : isMyTurn
                  ? phase === "draw" ? "Your Turn · Draw a Card" : "Your Turn · Discard a Card"
                  : `${currentName}'s turn`}
            </div>
            <div className={`seat-mini${isMyTurn ? " active" : ""}`}>
              <div className="seat-avatar">Y</div>
              <div>
                <div className="seat-name" style={{ fontSize: 13 }}>You</div>
                <div className="seat-tag">{hand.length} cards · {handPoints} points</div>
              </div>
            </div>
          </div>
        </div>

        {/* Side panel */}
        <div className="side-panel">
          <div className="panel" style={{ padding: 18 }}>
            <h2 className="panel-title">Round Info</h2>
            <div className="stat-row"><span className="label">Turn</span><span className="value gold">{finished ? "—" : currentName}</span></div>
            <div className="stat-row"><span className="label">Turn #</span><span className="value">{gameState?.turnNumber ?? 0}</span></div>
            <div className="stat-row"><span className="label">Phase</span><span className="value">{phase}</span></div>
            <div className="stat-row"><span className="label">Wild Rank</span><span className="value gold">{wildRank}</span></div>
            <div className="stat-row"><span className="label">Stock</span><span className="value">{gameState?.drawPileCount ?? 0}</span></div>
          </div>

          <div className="panel" style={{ padding: 18 }}>
            <h2 className="panel-title">Your Hand · {handPoints} pts</h2>
            {groups.filter((g) => g.id !== 0).length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: 12.5, margin: "0 0 8px" }}>
                Select cards and press “Group Selected” to build melds.
              </p>
            ) : (
              groups.filter((g) => g.id !== 0).map((g) => {
                const { meld, pts } = groupInfo(g.cardIds);
                return (
                  <div key={g.id} className="meld">
                    <span className="meld-name">Group {g.id} {meld ? `· ${meld}` : ""}</span>
                    <span className={`meld-points${meld ? "" : " penalty"}`}>{pts} pts</span>
                  </div>
                );
              })
            )}
            {(gameState?.invalidDeclarations ?? []).map((d, i) => (
              <div key={i} className="meld">
                <span className="meld-name">{d.reason} · T{d.turnNumber}</span>
                <span className="meld-points penalty">{d.penalty} pts</span>
              </div>
            ))}
            <div className="wild-card" style={{ marginTop: 10 }}>
              <span style={{ fontSize: 18 }}>🃏</span>
              <span>Wild rank <b>{wildRank}</b> and printed jokers count <b>0 points</b>. Melded cards are safe.</span>
            </div>
          </div>

          <div className="panel" style={{ padding: 18 }}>
            <h2 className="panel-title">Actions</h2>
            {error && <div className="signin-error" style={{ marginBottom: 10 }}>{error}</div>}
            {notice && <div className="group-notice" style={{ marginBottom: 10 }}>{notice}</div>}
            <div className="action-stack">
              <button className="btn btn-primary" onClick={() => onDraw("stock")} disabled={!canDraw}>Draw Stock</button>
              <div className="action-row">
                <button className="btn btn-secondary" onClick={() => onDraw("discard")} disabled={!canDraw || !gameState?.discardTop}>
                  Take Discard
                </button>
                <button className="btn btn-secondary" onClick={handleDiscard} disabled={!canDiscard}>Discard</button>
              </div>
              <div className="action-row">
                <button className="btn btn-ghost" onClick={onDeclare} disabled={!canDeclare || finished}>Declare</button>
                <button className="btn btn-danger" onClick={onDrop} disabled={!canDrop}>Drop</button>
              </div>
              <button className="btn btn-ghost btn-block" onClick={onLeave}>Leave Table</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Main App Component */
function App() {
  const networkManager = {};

  const [showGame, setShowGame] = useState<boolean>(() => !!readJSON(SESSION_KEY)?.showGame);
  const [roomId, setRoomId] = useState<string | null>(() => readJSON(SESSION_KEY)?.roomId ?? null);
  const [maxPlayers, setMaxPlayers] = useState<number>(() => readJSON(SESSION_KEY)?.maxPlayers ?? 2);
  const [showWaiting, setShowWaiting] = useState<boolean>(() => !!readJSON(SESSION_KEY)?.showWaiting);

  // Persist the current room/screen so a reload resumes where you were
  useEffect(() => {
    writeJSON(SESSION_KEY, { showGame, showWaiting, roomId, maxPlayers });
  }, [showGame, showWaiting, roomId, maxPlayers]);

  // The network session lives here, so it survives waiting -> table transitions
  const messageRef = useRef<(data: any, from: string) => void>(() => {});

  const network = useRoomNetwork({
    roomId,
    playerName: readJSON(PROFILE_KEY)?.name ?? "Player",
    maxPlayers,
    active: showWaiting || showGame,
    onGameStart: () => {
      setShowWaiting(false);
      setShowGame(true);
    },
    onGameMessage: (data, from) => messageRef.current(data, from),
  });

  const session = useGameSession({
    network,
    isHost: network.isHost,
    roomState: network.roomState,
    active: showWaiting || showGame,
    started: showGame,
  });

  useEffect(() => {
    messageRef.current = session.handleMessage;
  });

  const handleRoomCreated = (roomIdVal: string, maxPlayersVal: number) => {
    setRoomId(roomIdVal);
    setMaxPlayers(maxPlayersVal);
    setShowWaiting(true);
  };

  const handleRoomJoined = (roomCode: string) => {
    setRoomId(roomCode.toUpperCase());
    setShowWaiting(true);
  };

  const handleStartGame = () => {
    setShowGame(true);
    setShowWaiting(false);
  };

  return (
    <div className="app-shell">
      {showWaiting ? (
        <RoomWaiting
          roomId={roomId ?? "KJ7Q9X2A"}
          onStartGame={handleStartGame}
          onCancel={() => {
            setShowWaiting(false);
            setRoomId(null);
          }}
          network={network}
        />
      ) : showGame ? (
        <GameTable
          onLeave={() => setShowGame(false)}
          gameState={session.gameState}
          error={session.error}
          myId={session.myId}
          onDraw={(source) => session.sendAction({ type: "draw", source })}
          onDiscard={(cardId) => session.sendAction({ type: "discard", cardId })}
          onDeclare={() => session.sendAction({ type: "declare" })}
          onDrop={() => session.sendAction({ type: "drop" })}
        />
      ) : (
        <GameLobby
          networkManager={networkManager}
          onRoomCreated={handleRoomCreated}
          onRoomJoined={handleRoomJoined}
        />
      )}
    </div>
  );
}

export default App;
