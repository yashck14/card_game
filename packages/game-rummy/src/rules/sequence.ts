
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";
import { getRankValue, isJoker } from "./cardUtils";

export function isValidSequence(
  cards: RummyCard[],
  wildRank: Rank,
  allowJokers = true
): boolean {
  if (cards.length < 3) return false;

  const naturalCards = cards.filter(
    card => !isJoker(card, wildRank)
  );

  const jokerCount = cards.length - naturalCards.length;

  if (!allowJokers && jokerCount > 0) return false;
  if (naturalCards.length === 0) return false;

  const first = naturalCards[0]!;

  if (first.kind !== "standard") return false;

  const suit = first.card.suit;

  const values: number[] = [];

  for (const card of naturalCards) {
    if (card.kind !== "standard") return false;
    if (card.card.suit !== suit) return false;

    const value = getRankValue(card.card.rank);

    if (values.includes(value)) return false;

    values.push(value);
  }

  // Ace can be treated as 1 or 14.
  const possibleValues = [
    values,
    values.map(value => value === 1 ? 14 : value)
  ];

  for (const variant of possibleValues) {
    const sorted = [...variant].sort((a, b) => a - b);

    const start = Math.max(
      1,
      sorted[sorted.length - 1]! - cards.length + 1
    );

    const end = Math.min(
      sorted[0]!,
      14 - cards.length
    );

    for (let sequenceStart = start; sequenceStart <= end; sequenceStart++) {
      const sequence = Array.from(
        { length: cards.length },
        (_, index) => sequenceStart + index
      );

      const missing = sequence.filter(
        value => !sorted.includes(value)
      ).length;

      if (missing === jokerCount) return true;
    }
  }

  return false;
}

export function isPureSequence(
  cards: RummyCard[],
  wildRank: Rank
): boolean {
  return isValidSequence(cards, wildRank, false);
}
