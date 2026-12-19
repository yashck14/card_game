import type { RummyGameState } from "../types/game";
import type { RummyRules } from "../types/rules";

export type DropResultType = "first-drop" | "middle-drop";

export interface DropConfig {
  firstDropPenalty: number;
  middleDropPenalty: number;
  maxPenalty: number;
}

export function canDrop(
  state: RummyGameState,
  playerId: string,
  rules: RummyRules
): { canDrop: boolean; resultType: DropResultType | null; penalty: number } {
  const player = state.players[state.currentPlayerIndex];

  if (!player || player.id !== playerId) {
    return { canDrop: false, resultType: null, penalty: 0 };
  }

  // Check if any invalid declarations have already been made this turn
  // First drop: player hasn't drawn any card yet this turn
  // Middle drop: player has drawn a card but hasn't declared

  const isFirstDrop = state.turnNumber === 1 && state.invalidDeclarations.length === 0;

  if (isFirstDrop) {
    return {
      canDrop: true,
      resultType: "first-drop",
      penalty: rules.firstDropPenalty,
    };
  }

  // Middle drop: player has taken at least one turn (beyond the first)
  // and hasn't declared yet
  const hasTakenMultipleTurns = state.turnNumber > 1;

  if (hasTakenMultipleTurns) {
    return {
      canDrop: true,
      resultType: "middle-drop",
      penalty: rules.middleDropPenalty,
    };
  }

  return { canDrop: false, resultType: null, penalty: 0 };
}

export function performDrop(
  state: RummyGameState,
  playerId: string,
  rules: RummyRules
): RummyGameState {
  const player = state.players[state.currentPlayerIndex];

  if (!player || player.id !== playerId) {
    throw new Error("It is not your turn.");
  }

  const dropInfo = canDrop(state, playerId, rules);

  if (!dropInfo.canDrop) {
    throw new Error("Cannot drop at this point in the game.");
  }

  // For first drop, the player keeps their hand but receives penalty
  // For middle drop, same - penalty is applied at the end of the match
  const penalty = dropInfo.penalty;

  // Move to next player's turn
  const nextPlayerIndex = (
    state.currentPlayerIndex + 1
  ) % state.players.length;

  return {
    ...state,
    currentPlayerIndex: nextPlayerIndex,
    turnNumber: state.turnNumber + 1,
    phase: "draw",
    // Add penalty tracking via invalidDeclarations for scoring
    invalidDeclarations: [
      ...state.invalidDeclarations,
      {
        playerId,
        turnNumber: state.turnNumber,
        penalty,
        reason: dropInfo.resultType ?? "invalid-declaration",
      },
    ],
  };
}
