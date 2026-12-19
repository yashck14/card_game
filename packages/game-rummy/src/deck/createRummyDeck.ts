
import {
  createDeck
} from "@card-platform/game-core";

import type {
  Rank
} from "@card-platform/game-core";

import type {
  RummyCard,
  RummyDeck
} from "../types/rummy";

const RANKS: Rank[] = [
  "A", "2", "3", "4", "5", "6", "7",
  "8", "9", "10", "J", "Q", "K"
];

export function createRummyDeck(
  selectedWildRank?: Rank
): RummyDeck {
  const wildRank =
    selectedWildRank ??
    RANKS[Math.floor(Math.random() * RANKS.length)]!;

  const cards: RummyCard[] = [];

  for (let deckNumber = 1; deckNumber <= 2; deckNumber++) {
    const standardCards = createDeck();

    for (const card of standardCards) {
      cards.push({
        kind: "standard",
        card: {
          ...card,
          id: `deck-${deckNumber}-${card.id}`
        },
        deckNumber
      });
    }

    for (let jokerNumber = 1; jokerNumber <= 2; jokerNumber++) {
      cards.push({
        kind: "printed-joker",
        id: `deck-${deckNumber}-joker-${jokerNumber}`,
        deckNumber
      });
    }
  }

  return {
    cards,
    wildRank
  };
}
