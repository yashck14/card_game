
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";
import { isJoker } from "./cardUtils";

export function isValidSet(
  cards: RummyCard[],
  wildRank: Rank
): boolean {
  if (cards.length < 3 || cards.length > 4) {
    return false;
  }

  const naturalCards = cards.filter(
    card => !isJoker(card, wildRank)
  );

  if (naturalCards.length === 0) return false;

  const first = naturalCards[0]!;

  if (first.kind !== "standard") return false;

  const rank = first.card.rank;

  const suits = new Set<string>();

  for (const card of naturalCards) {
    if (card.kind !== "standard") return false;

    if (card.card.rank !== rank) return false;

    if (suits.has(card.card.suit)) return false;

    suits.add(card.card.suit);
  }

  return true;
}
