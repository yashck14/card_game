
import type { RummyGameState } from "../types/game";
import { validateDeclaration } from "../rules/declaration";

export function declareWinner(
  state: RummyGameState,
  playerId: string
): RummyGameState {
  const player = state.players[state.currentPlayerIndex];

  if (!player || player.id !== playerId) {
    throw new Error("It is not your turn.");
  }

  // A declaration can only be made when the game is in the draw phase
  // and the player has exactly 13 cards in hand.
  if (state.phase !== "draw") {
    throw new Error("A declaration can only be made on your turn.");
  }

  const result = validateDeclaration(player.hand, state.wildRank);

  // Valid declaration: finish the game.
  if (result.valid) {
    return {
      ...state,
      phase: "finished",
      winnerId: playerId,
    };
  }

  // Invalid declaration: apply penalty and pass the turn.
  return {
    ...state,
    currentPlayerIndex:
      (state.currentPlayerIndex + 1) % state.players.length,
    turnNumber: state.turnNumber + 1,
    phase: "draw",
    winnerId: null,
    invalidDeclarations: [
      ...state.invalidDeclarations,
      {
        playerId,
        turnNumber: state.turnNumber,
        penalty: state.rules.invalidDeclarationPenalty,
        reason: result.reason ?? "Invalid declaration",
      },
    ],
  };
}
