
import type { Rank } from "@card-platform/game-core";
import type { RummyCard } from "../types/rummy";
import type { RummyCombination } from "../rules/declaration";
import { getCardPoints } from "./cardPoints";

export interface RummyScoringConfig {
  maxPenalty: number;
  firstDropPenalty: number;
  middleDropPenalty: number;
  invalidDeclarationPenalty: number;
}

export const DEFAULT_SCORING: RummyScoringConfig = {
  maxPenalty: 80,
  firstDropPenalty: 20,
  middleDropPenalty: 40,
  invalidDeclarationPenalty: 80,
};

export type PlayerResultType =
  | "winner"
  | "loser"
  | "first-drop"
  | "middle-drop"
  | "invalid-declaration";

export interface PlayerScoreInput {
  playerId: string;
  result: PlayerResultType;
  hand: RummyCard[];
  combinations?: RummyCombination[];
  wildRank?: Rank;
  invalidDeclarationCount?: number;
}

export interface PlayerScore {
  playerId: string;
  penalty: number;
}

export function calculatePlayerPenalty(
  input: PlayerScoreInput,
  config: RummyScoringConfig = DEFAULT_SCORING
): PlayerScore {
  if (input.result === "winner") {
    return { playerId: input.playerId, penalty: 0 };
  }

  const invalidCount =
    input.invalidDeclarationCount ??
    (input.result === "invalid-declaration" ? 1 : 0);

  const invalidPenalty =
    invalidCount * config.invalidDeclarationPenalty;

  if (input.result === "invalid-declaration" && invalidCount === 0) {
    return {
      playerId: input.playerId,
      penalty: Math.min(
        config.invalidDeclarationPenalty,
        config.maxPenalty
      ),
    };
  }

  if (input.result === "first-drop") {
    return {
      playerId: input.playerId,
      penalty: Math.min(
        config.firstDropPenalty + invalidPenalty,
        config.maxPenalty
      ),
    };
  }

  if (input.result === "middle-drop") {
    return {
      playerId: input.playerId,
      penalty: Math.min(
        config.middleDropPenalty + invalidPenalty,
        config.maxPenalty
      ),
    };
  }

  const groupedIds = new Set(
    (input.combinations ?? []).flatMap(
      combination =>
        combination.cards.map(card =>
          card.kind === "standard"
            ? card.card.id
            : card.id
        )
    )
  );

  const ungroupedPoints = input.hand.reduce(
    (total, card) => {
      const id =
        card.kind === "standard"
          ? card.card.id
          : card.id;

      return groupedIds.has(id)
        ? total
        : total + getCardPoints(card, input.wildRank);
    },
    0
  );

  return {
    playerId: input.playerId,
    penalty: Math.min(
      ungroupedPoints + invalidPenalty,
      config.maxPenalty
    ),
  };
}
