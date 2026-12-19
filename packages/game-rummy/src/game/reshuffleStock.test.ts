
import { describe, expect, it } from "vitest";
import { createRummyDeck } from "../deck/createRummyDeck";
import { reshuffleStock } from "./reshuffleStock";

describe("reshuffleStock", () => {
  it("moves discarded cards into the draw pile", () => {
    const deck = createRummyDeck("7");
    const cards = deck.cards.slice(0, 5);

    const result = reshuffleStock([], cards);

    expect(result.drawPile).toHaveLength(4);
    expect(result.discardPile).toHaveLength(1);
  });

  it("keeps the top discard card unchanged", () => {
    const deck = createRummyDeck("7");
    const cards = deck.cards.slice(0, 5);
    const topCard = cards[4]!;

    const result = reshuffleStock([], cards);

    expect(result.discardPile).toEqual([topCard]);
  });

  it("does not reshuffle when draw pile has cards", () => {
    const deck = createRummyDeck("7");
    const drawPile = deck.cards.slice(0, 5);
    const discardPile = deck.cards.slice(5, 8);

    const result = reshuffleStock(drawPile, discardPile);

    expect(result.drawPile).toEqual(drawPile);
    expect(result.discardPile).toEqual(discardPile);
  });

  it("throws when there are not enough cards", () => {
    const deck = createRummyDeck("7");

    expect(() => reshuffleStock([], [])).toThrow();
    expect(() => reshuffleStock([], [deck.cards[0]!])).toThrow();
  });
});
