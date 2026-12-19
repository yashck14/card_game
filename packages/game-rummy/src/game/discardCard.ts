

import type { RummyGameState } from "../types/game";

function getCardId(
  card: RummyGameState["players"][number]["hand"][number]
): string {
  return card.kind === "standard"
    ? card.card.id
    : card.id;
}

export function discardCard(
  state: RummyGameState,
  playerId: string,
  cardId: string
): RummyGameState {
  if (state.phase !== "discard") {
    throw new Error("You must draw a card before discarding.");
  }

  const currentPlayer = state.players[state.currentPlayerIndex];

  if (!currentPlayer || currentPlayer.id !== playerId) {
    throw new Error("It is not your turn.");
  }

  const cardIndex = currentPlayer.hand.findIndex(
    card => getCardId(card) === cardId
  );

  if (cardIndex === -1) {
    throw new Error("This card is not in your hand.");
  }

  const discardedCard = currentPlayer.hand[cardIndex]!;

  const updatedHand = currentPlayer.hand.filter(
    (_, index) => index !== cardIndex
  );

  const updatedPlayers = state.players.map((player, index) =>
    index === state.currentPlayerIndex
      ? { ...player, hand: updatedHand }
      : player
  );

  const nextPlayerIndex =
    (state.currentPlayerIndex + 1) % state.players.length;

  return {
    ...state,
    players: updatedPlayers,
    discardPile: [...state.discardPile, discardedCard],
    currentPlayerIndex: nextPlayerIndex,
    phase: "draw",
    turnNumber: state.turnNumber + 1
  };
}
