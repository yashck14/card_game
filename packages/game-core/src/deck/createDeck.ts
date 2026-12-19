
import type { Card, Rank, Suit } from "../types/card";

const SUITS: Suit[] = [
  "hearts",
  "diamonds",
  "clubs",
  "spades"
];

const RANKS: Rank[] = [
  "A", "2", "3", "4", "5", "6", "7",
  "8", "9", "10", "J", "Q", "K"
];

export function createDeck(): Card[] {
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank
      });
    }
  }

  return deck;
}
