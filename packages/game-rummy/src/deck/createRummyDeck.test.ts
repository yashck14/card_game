
import { describe, expect, it } from "vitest";
import { createRummyDeck } from "./createRummyDeck";

describe("Rummy deck", () => {
  it("creates 108 cards", () => {
    const result = createRummyDeck("A");

    expect(result.cards).toHaveLength(108);
  });

  it("creates 104 standard cards", () => {
    const result = createRummyDeck("A");

    const standardCards = result.cards.filter(
      card => card.kind === "standard"
    );

    expect(standardCards).toHaveLength(104);
  });

  it("creates 4 printed jokers", () => {
    const result = createRummyDeck("A");

    const jokers = result.cards.filter(
      card => card.kind === "printed-joker"
    );

    expect(jokers).toHaveLength(4);
  });

  it("uses the selected wild rank", () => {
    const result = createRummyDeck("K");

    expect(result.wildRank).toBe("K");
  });

  it("generates unique card IDs", () => {
    const result = createRummyDeck("A");

    const ids = result.cards.map(card =>
      card.kind === "standard" ? card.card.id : card.id
    );

    expect(new Set(ids).size).toBe(108);
  });
});
