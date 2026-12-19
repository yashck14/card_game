
import { describe, expect, it } from "vitest";

import {
  createRummyDeck,
  isValidSequence,
  isPureSequence,
  isValidSet
} from "../index";

const deck = createRummyDeck("K");

const getCard = (suit: "hearts" | "diamonds" | "clubs" | "spades", rank: string) =>
  deck.cards.find(
    card =>
      card.kind === "standard" &&
      card.card.suit === suit &&
      card.card.rank === rank
  )!;

const joker = deck.cards.find(
  card => card.kind === "printed-joker"
)!;

describe("Rummy rules", () => {
  it("recognizes a pure sequence", () => {
    const cards = [
      getCard("hearts", "4"),
      getCard("hearts", "5"),
      getCard("hearts", "6")
    ];

    expect(isPureSequence(cards, "K")).toBe(true);
  });

  it("recognizes an impure sequence", () => {
    const cards = [
      getCard("hearts", "4"),
      getCard("hearts", "5"),
      joker
    ];

    expect(isValidSequence(cards, "K")).toBe(true);
    expect(isPureSequence(cards, "K")).toBe(false);
  });

  it("rejects a sequence with different suits", () => {
    const cards = [
      getCard("hearts", "4"),
      getCard("diamonds", "5"),
      getCard("hearts", "6")
    ];

    expect(isValidSequence(cards, "K")).toBe(false);
  });

  it("recognizes a valid set", () => {
    const cards = [
      getCard("hearts", "7"),
      getCard("diamonds", "7"),
      getCard("clubs", "7")
    ];

    expect(isValidSet(cards, "K")).toBe(true);
  });

  it("rejects duplicate suits in a set", () => {
    const cards = [
      getCard("hearts", "7"),
      getCard("hearts", "7"),
      getCard("clubs", "7")
    ];

    expect(isValidSet(cards, "K")).toBe(false);
  });
});

