
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";

const RANK_VALUES: Record<Rank, number> = {
  A: 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 11,
  Q: 12,
  K: 13
};

export function getRankValue(rank: Rank): number {
  return RANK_VALUES[rank];
}

export function isJoker(
  card: RummyCard,
  wildRank: Rank
): boolean {
  return (
    card.kind === "printed-joker" ||
    card.card.rank === wildRank
  );
}

export function getSuit(card: RummyCard) {
  return card.kind === "standard"
    ? card.card.suit
    : null;
}
