
import type { RummyGameState } from "../types/game";
import type { RummyCombination } from "../rules/declaration";
import type { RummyMatchResults } from "../types/results";
import { calculatePlayerPenalty } from "./calculateScore";

export function calculateMatchResults(
  game: RummyGameState,
  combinationsByPlayer: Record<string, RummyCombination[]> = {}
): RummyMatchResults {
  if (game.phase !== "finished") {
    throw new Error("Cannot calculate results before the game finishes");
  }

  if (!game.winnerId) {
    throw new Error("Game has no recorded winner");
  }

  const winner = game.players.find(
    player => player.id === game.winnerId
  );

  if (!winner) {
    throw new Error("Winner not found in game players");
  }

  const scores = game.players.map(player => {
    const invalidDeclarationCount =
      game.invalidDeclarations.filter(
        declaration => declaration.playerId === player.id
      ).length;

    return calculatePlayerPenalty(
      {
        playerId: player.id,
        result:
          player.id === game.winnerId ? "winner" : "loser",
        hand: player.hand,
        combinations: combinationsByPlayer[player.id],
        wildRank: game.wildRank,
        invalidDeclarationCount,
      },
      game.rules
    );
  });

  return {
    gameId: game.gameId,
    winnerId: game.winnerId,
    scores,
    totalPlayers: game.players.length,
  };
}
