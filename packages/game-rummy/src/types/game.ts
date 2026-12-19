
import type { Rank } from "@card-platform/game-core";
import type { RummyCard, RummyPlayer } from "./rummy";
import type { RummyRules } from "./rules";

export type GamePhase = "draw" | "discard" | "finished";

export type DrawSource = "stock" | "discard";

export interface RummyGameState {
  gameId: string;
  players: RummyPlayer[];
  wildRank: Rank;
  drawPile: RummyCard[];
  discardPile: RummyCard[];
  currentPlayerIndex: number;
  phase: GamePhase;
  turnNumber: number;
  winnerId: string | null;
  rules: RummyRules;
  invalidDeclarations: InvalidDeclaration[];
}

export interface InvalidDeclaration {
  playerId: string;
  turnNumber: number;
  penalty: number;
  reason: string;
}

export interface NewGamePlayer {
  id: string;
  name: string;
}
