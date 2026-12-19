
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";

import { isValidSequence, isPureSequence } from "./sequence";
import { isValidSet } from "./set";

export type CombinationType = "sequence" | "set";

export interface RummyCombination {
  type: CombinationType;
  cards: RummyCard[];
  isPure: boolean;
}

export interface DeclarationResult {
  valid: boolean;
  combinations: RummyCombination[];
  reason?: string;
}

interface Candidate {
  mask: number;
  combination: RummyCombination;
}

const REQUIRED_CARDS = 13;

function getCardId(card: RummyCard): string {
  return card.kind === "standard"
    ? card.card.id
    : card.id;
}

function generateCandidates(
  cards: RummyCard[],
  wildRank: Rank
): Candidate[] {
  const candidates: Candidate[] = [];
  const total = 1 << cards.length;

  for (let mask = 1; mask < total; mask++) {
    const selectedCards = cards.filter(
      (_, index) => (mask & (1 << index)) !== 0
    );

    if (selectedCards.length < 3) continue;

    if (isValidSequence(selectedCards, wildRank)) {
      candidates.push({
        mask,
        combination: {
          type: "sequence",
          cards: selectedCards,
          isPure: isPureSequence(selectedCards, wildRank)
        }
      });
    }

    if (isValidSet(selectedCards, wildRank)) {
      candidates.push({
        mask,
        combination: {
          type: "set",
          cards: selectedCards,
          isPure: false
        }
      });
    }
  }

  return candidates;
}

export function validateDeclaration(
  cards: RummyCard[],
  wildRank: Rank
): DeclarationResult {
  if (cards.length !== REQUIRED_CARDS) {
    return {
      valid: false,
      combinations: [],
      reason: "A declaration must contain exactly 13 cards."
    };
  }

  const ids = cards.map(getCardId);

  if (new Set(ids).size !== ids.length) {
    return {
      valid: false,
      combinations: [],
      reason: "Duplicate physical cards are not allowed."
    };
  }

  const candidates = generateCandidates(cards, wildRank);

  // Index candidates by the cards they contain.
  const candidatesByCard: Candidate[][] = Array.from(
    { length: cards.length },
    () => []
  );

  for (const candidate of candidates) {
    for (let index = 0; index < cards.length; index++) {
      if ((candidate.mask & (1 << index)) !== 0) {
        candidatesByCard[index]!.push(candidate);
      }
    }
  }

  const fullMask = (1 << cards.length) - 1;

  const memo = new Map<
    string,
    RummyCombination[] | null
  >();

  function search(
    remainingMask: number,
    sequenceCount: number,
    hasPureSequence: boolean
  ): RummyCombination[] | null {
    if (remainingMask === 0) {
      return sequenceCount >= 2 && hasPureSequence
        ? []
        : null;
    }

    const key = `${remainingMask}:${sequenceCount}:${hasPureSequence}`;

    if (memo.has(key)) {
      return memo.get(key)!;
    }

    // Pick the first ungrouped card.
    let firstIndex = 0;

    while (
      (remainingMask & (1 << firstIndex)) === 0
    ) {
      firstIndex++;
    }

    for (const candidate of candidatesByCard[firstIndex]!) {
      // Candidate must contain only remaining cards.
      if ((candidate.mask & remainingMask) !== candidate.mask) {
        continue;
      }

      const combination = candidate.combination;

      const nextSequenceCount = Math.min(
        2,
        sequenceCount +
          (combination.type === "sequence" ? 1 : 0)
      );

      const nextHasPureSequence =
        hasPureSequence ||
        (combination.type === "sequence" && combination.isPure);

      const result = search(
        remainingMask ^ candidate.mask,
        nextSequenceCount,
        nextHasPureSequence
      );

      if (result !== null) {
        const solution = [combination, ...result];
        memo.set(key, solution);
        return solution;
      }
    }

    memo.set(key, null);
    return null;
  }

  const combinations = search(fullMask, 0, false);

  if (combinations === null) {
    return {
      valid: false,
      combinations: [],
      reason:
        "Cards cannot be arranged into a valid declaration. You need two sequences, including at least one pure sequence."
    };
  }

  return {
    valid: true,
    combinations
  };
}
