
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";

const POINTS: Record<Rank, number> = {
  A: 10,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 10,
  Q: 10,
  K: 10,
};

export function getCardPoints(
  card: RummyCard,
  wildRank?: Rank
): number {
  if (card.kind === "printed-joker") {
    return 0;
  }

  // Wild-rank cards act as jokers.
  if (wildRank && card.card.rank === wildRank) {
    return 0;
  }

  return POINTS[card.card.rank];
}
