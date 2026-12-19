
import { describe, expect, it } from "vitest";
import {
  createDeck,
  shuffleDeck,
  dealCards
} from "../index";

describe("Card engine", () => {
  it("creates a 52-card deck", () => {
    const deck = createDeck();

    expect(deck).toHaveLength(52);
    expect(new Set(deck.map(card => card.id)).size).toBe(52);
  });

  it("shuffles without changing the original deck", () => {
    const deck = createDeck();
    const shuffled = shuffleDeck(deck);

    expect(deck).toHaveLength(52);
    expect(shuffled).toHaveLength(52);
    expect(new Set(shuffled.map(card => card.id)).size).toBe(52);
  });

  it("deals cards to four players", () => {
    const deck = createDeck();
    const result = dealCards(deck, 4, 13);

    expect(result.hands).toHaveLength(4);
    expect(result.hands.every(hand => hand.length === 13)).toBe(true);
    expect(result.remainingDeck).toHaveLength(0);
  });

  it("rejects an invalid deal", () => {
    expect(() => dealCards(createDeck(), 5, 11)).toThrow(
      "Not enough cards in the deck"
    );
  });
});
