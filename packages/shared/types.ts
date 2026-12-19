import type { RummyGameState } from "@card-platform/game-rummy/types/game";

export type GameEvent =
  | "join-room"
  | "leave-room"
  | "card-drawn"
  | "card-discarded"
  | "declare"
  | "game-start"
  | "game-state"
  | "game-over"
  | "error"
  | "player-joined"
  | "player-left";

export interface BaseGameEvent {
  type: GameEvent;
  roomId: string;
  timestamp: number;
}

export interface JoinRoomEvent extends BaseGameEvent {
  type: "join-room";
  playerName: string;
  playerId: string;
}

export interface LeaveRoomEvent extends BaseGameEvent {
  type: "leave-room";
  playerId: string;
}

export interface CardDrawnEvent extends BaseGameEvent {
  type: "card-drawn";
  playerId: string;
  card: {
    kind: "standard" | "printed-joker";
    id: string;
    suit?: string;
    rank?: string;
  };
}

export interface CardDiscardedEvent extends BaseGameEvent {
  type: "card-discarded";
  playerId: string;
  card: {
    kind: "standard" | "printed-joker";
    id: string;
    suit?: string;
    rank?: string;
  };
}

export interface DeclareEvent extends BaseGameEvent {
  type: "declare";
  playerId: string;
  valid: boolean;
  reason?: string;
}

export interface GameStartEvent extends BaseGameEvent {
  type: "game-start";
  wildRank: string;
  players: PlayerSummary[];
}

export interface PlayerSummary {
  id: string;
  name: string;
  isHost: boolean;
}

export interface GameStateUpdateEvent extends BaseGameEvent {
  type: "game-state";
  state: RummyGameState;
}

export interface ErrorEvent extends BaseGameEvent {
  type: "error";
  message: string;
}

export type NetworkEvent =
  | JoinRoomEvent
  | LeaveRoomEvent
  | CardDrawnEvent
  | CardDiscardedEvent
  | DeclareEvent
  | GameStartEvent
  | GameStateUpdateEvent
  | ErrorEvent;
