/**
 * Card Platform Backend — Signaling + Google Auth
 * Converts TypeScript to plain JavaScript for easy deployment
 */

import express from "express";
import { createServer as createHttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { OAuth2Client } from "google-auth-library";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const httpServer = createHttpServer(app);

// CORS_ORIGIN is a comma-separated list in .env
const corsOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const io = new SocketIOServer(httpServer, {
  cors: { origin: corsOrigins, methods: ["GET", "POST"], credentials: true },
});

// --- Middleware ---
app.use(express.json());

// --- In-memory room store: roomId -> { players: {socketId: name}, maxPlayers } ---
const rooms = {};

const roomList = () =>
  Object.entries(rooms)
    .filter(([, room]) => Object.keys(room.players || {}).length > 0)
    .map(([roomId, room]) => ({
      roomId,
      players: Object.keys(room.players || {}).length,
      maxPlayers: room.maxPlayers,
      host: Object.entries(room.players || {})[0]?.[1] || "Host",
    }));

const broadcastRoomList = () => io.emit("rooms-updated", roomList());

const emitRoomState = (roomId) => {
  const room = rooms[roomId];
  if (!room) return;
  io.to(roomId).emit("room-state", {
    roomId,
    maxPlayers: room.maxPlayers,
    players: Object.entries(room.players || {}).map(([socketId, name]) => ({ socketId, name })),
  });
};

const removePlayerFromRooms = (socketId) => {
  for (const roomId of Object.keys(rooms)) {
    const room = rooms[roomId];
    if (!(socketId in room.players)) continue;
    delete room.players[socketId];
    if (Object.keys(room.players).length === 0) {
      delete rooms[roomId];
    } else {
      io.to(roomId).emit("player-left", { socketId });
      emitRoomState(roomId);
    }
  }
  broadcastRoomList();
};

// --- Google OAuth ---
const googleClient = new OAuth2Client();
async function verifyGoogleIdToken(idToken) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload) throw new Error("Invalid Google ID token payload");
  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name,
    picture: payload.picture,
    given_name: payload.given_name,
    family_name: payload.family_name,
  };
}

// --- REST ---
app.get("/healthz", (_req, res) => res.json({ ok: true, timestamp: Date.now() }));
app.get("/debug/rooms", (_req, res) => res.json({ rooms: roomList() }));

app.post("/api/auth/google", async (req, res) => {
  try {
    const { idToken } = req.body ?? {};
    if (!idToken) return res.status(400).json({ error: "idToken required" });
    const user = await verifyGoogleIdToken(idToken);
    res.json({ ok: true, user });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error("Google auth error:", message);
    res.status(401).json({ error: "Invalid Google token", detail: message });
  }
});

// --- Socket.IO signaling ---
io.on("connection", (socket) => {
  console.log("Signal server: Client connected:", socket.id);
  socket.emit("rooms-updated", roomList());

  socket.on("list-rooms", (ack) => {
    if (typeof ack === "function") ack(roomList());
    else socket.emit("rooms-updated", roomList());
  });

  socket.on("join-room", (roomId, playerName, maxPlayers) => {
    if (!roomId || typeof roomId !== "string") return;
    const name = typeof playerName === "string" && playerName.trim() ? playerName : "Player";

    if (!rooms[roomId]) {
      const capacity = Number(maxPlayers);
      rooms[roomId] = {
        players: {},
        maxPlayers: Number.isFinite(capacity) ? Math.min(6, Math.max(2, capacity)) : 2,
      };
    }

    const room = rooms[roomId];
    if (!(socket.id in room.players) && Object.keys(room.players).length >= room.maxPlayers) {
      socket.emit("room-full", { roomId });
      return;
    }

    socket.join(roomId);
    room.players[socket.id] = name;

    emitRoomState(roomId);
    broadcastRoomList();
  });

  socket.on("signal", (toSocketId, signalData) => {
    io.to(toSocketId).emit("signal", socket.id, signalData);
  });

  socket.on("leave-room", (roomId) => {
    socket.leave(roomId);
    removePlayerFromRooms(socket.id);
  });

  socket.on("disconnect", () => {
    console.log("Signal server: Client disconnected:", socket.id);
    removePlayerFromRooms(socket.id);
  });
});

// --- Start ---
const PORT = Number(process.env.PORT) || 3000;
httpServer.listen(PORT, () => {
  console.log(`Card Platform Server running on port ${PORT}`);
  console.log(`Signaling via Socket.IO (CORS: ${corsOrigins.join(", ")})`);
  console.log(`Google OAuth at /api/auth/google`);
});

export default app;