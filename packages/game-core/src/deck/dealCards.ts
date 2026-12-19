
import type { Card } from "../types/card";

export interface DealResult {
  hands: Card[][];
  remainingDeck: Card[];
}

export function dealCards(
  deck: Card[],
  playerCount: number,
  cardsPerPlayer: number
): DealResult {
  if (!Number.isInteger(playerCount) || playerCount < 1) {
    throw new Error("Player count must be a positive integer");
  }

  if (!Number.isInteger(cardsPerPlayer) || cardsPerPlayer < 1) {
    throw new Error("Cards per player must be a positive integer");
  }

  const requiredCards = playerCount * cardsPerPlayer;

  if (requiredCards > deck.length) {
    throw new Error("Not enough cards in the deck");
  }

  const hands: Card[][] = Array.from(
    { length: playerCount },
    () => []
  );

  let index = 0;

  for (let round = 0; round < cardsPerPlayer; round++) {
    for (let player = 0; player < playerCount; player++) {
      hands[player]!.push(deck[index++]!);
    }
  }

  return {
    hands,
    remainingDeck: deck.slice(index)
  };
}
