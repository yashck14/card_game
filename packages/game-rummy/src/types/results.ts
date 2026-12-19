
import type { PlayerScore } from "../scoring/calculateScore";

export interface RummyMatchResults {
  gameId: string;
  winnerId: string;
  scores: PlayerScore[];
  totalPlayers: number;
}
