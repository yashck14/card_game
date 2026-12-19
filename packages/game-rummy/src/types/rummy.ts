
import type { Card, Rank } from "@card-platform/game-core";

export type RummyCard =
  | {
      kind: "standard";
      card: Card;
      deckNumber: number;
    }
  | {
      kind: "printed-joker";
      id: string;
      deckNumber: number;
    };

export interface RummyDeck {
  cards: RummyCard[];
  wildRank: Rank;
}

export interface RummyPlayer {
  id: string;
  name: string;
  hand: RummyCard[];
}


