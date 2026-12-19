
import { describe, expect, it } from "vitest";

import {
  createRummyDeck,
  validateDeclaration
} from "../index";

import type { RummyCard, Rank, Suit } from "../index";

const deck = createRummyDeck("K");

function getCard(suit: Suit, rank: Rank): RummyCard {
  const card = deck.cards.find(
    item =>
      item.kind === "standard" &&
      item.card.suit === suit &&
      item.card.rank === rank
  );

  if (!card) throw new Error(`Card not found: ${suit}-${rank}`);

  return card;
}

const validDeclaration = [
  // Pure sequence 1
  getCard("hearts", "4"),
  getCard("hearts", "5"),
  getCard("hearts", "6"),

  // Pure sequence 2
  getCard("diamonds", "7"),
  getCard("diamonds", "8"),
  getCard("diamonds", "9"),

  // Set 1
  getCard("hearts", "10"),
  getCard("diamonds", "10"),
  getCard("clubs", "10"),

  // Set 2
  getCard("hearts", "J"),
  getCard("diamonds", "J"),
  getCard("clubs", "J"),
  getCard("spades", "J")
];

const oneSequenceDeclaration = [
  // Only one pure sequence
  getCard("hearts", "4"),
  getCard("hearts", "5"),
  getCard("hearts", "6"),

  // Three sets
  getCard("hearts", "7"),
  getCard("diamonds", "7"),
  getCard("clubs", "7"),

  getCard("hearts", "8"),
  getCard("diamonds", "8"),
  getCard("clubs", "8"),

  getCard("hearts", "9"),
  getCard("diamonds", "9"),
  getCard("clubs", "9"),
  getCard("spades", "9")
];

describe("Rummy declaration", () => {
  it("accepts a valid 13-card declaration", () => {
    const result = validateDeclaration(validDeclaration, "K");

    expect(result.valid).toBe(true);
    expect(result.combinations.length).toBeGreaterThan(0);
  });

  it("rejects a declaration with only one sequence", () => {
    const result = validateDeclaration(
      oneSequenceDeclaration,
      "K"
    );

    expect(result.valid).toBe(false);
  });

  it("rejects a declaration with fewer than 13 cards", () => {
    const result = validateDeclaration(
      validDeclaration.slice(0, 12),
      "K"
    );

    expect(result.valid).toBe(false);
  });

  it("rejects duplicate physical cards", () => {
    const duplicateCards = [
      ...validDeclaration.slice(0, 12),
      validDeclaration[0]!
    ];

    const result = validateDeclaration(duplicateCards, "K");

    expect(result.valid).toBe(false);
    expect(result.reason).toContain("Duplicate");
  });

  it("returns the actual combinations for a valid declaration", () => {
    const result = validateDeclaration(validDeclaration, "K");

    expect(result.valid).toBe(true);

    const totalCards = result.combinations.reduce(
      (total, combination) => total + combination.cards.length,
      0
    );

    expect(totalCards).toBe(13);
  });
});
