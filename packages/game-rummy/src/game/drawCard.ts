
import type { RummyGameState, DrawSource } from "../types/game";
import { reshuffleStock } from "./reshuffleStock";

export function drawCard(
  state: RummyGameState,
  playerId: string,
  source: DrawSource
): RummyGameState {
  if (state.phase !== "draw") {
    throw new Error("Cannot draw a card during this phase");
  }

  const player = state.players[state.currentPlayerIndex];

  if (!player || player.id !== playerId) {
    throw new Error("It is not your turn.");
  }

  let drawPile = state.drawPile;
  let discardPile = state.discardPile;

  if (source === "stock") {
    // Reshuffle the discard pile if the stock is empty.
    if (drawPile.length === 0) {
      const piles = reshuffleStock(drawPile, discardPile);
      drawPile = piles.drawPile;
      discardPile = piles.discardPile;
    }

    if (drawPile.length === 0) {
      throw new Error("The stock pile is empty");
    }

    const card = drawPile[drawPile.length - 1]!;

    drawPile = drawPile.slice(0, -1);

    return {
      ...state,
      drawPile,
      discardPile,
      players: state.players.map((currentPlayer, index) =>
        index === state.currentPlayerIndex
          ? {
              ...currentPlayer,
              hand: [...currentPlayer.hand, card],
            }
          : currentPlayer
      ),
      phase: "discard",
    };
  }

  // Draw from the discard pile.
  if (discardPile.length === 0) {
    throw new Error("The discard pile is empty");
  }

  const card = discardPile[discardPile.length - 1]!;

  discardPile = discardPile.slice(0, -1);

  return {
    ...state,
    discardPile,
    players: state.players.map((currentPlayer, index) =>
      index === state.currentPlayerIndex
        ? {
            ...currentPlayer,
            hand: [...currentPlayer.hand, card],
          }
        : currentPlayer
    ),
    phase: "discard",
  };
}
