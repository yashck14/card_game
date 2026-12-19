
import { describe, expect, it } from "vitest";

import {
  createRummyDeck,
  getCardPoints,
  calculatePlayerPenalty
} from "../index";

const deck = createRummyDeck("K");

function getCard(rank: string) {
  return deck.cards.find(
    card =>
      card.kind === "standard" &&
      card.card.rank === rank
  )!;
}

const joker = deck.cards.find(
  card => card.kind === "printed-joker"
)!;

describe("Rummy scoring", () => {
  it("assigns 10 points to face cards", () => {
    expect(getCardPoints(getCard("A"))).toBe(10);
    expect(getCardPoints(getCard("J"))).toBe(10);
    expect(getCardPoints(getCard("Q"))).toBe(10);
    expect(getCardPoints(getCard("K"))).toBe(10);
  });

  it("assigns zero points to printed jokers", () => {
    expect(getCardPoints(joker)).toBe(0);
  });

  it("gives the winner zero penalty", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "winner",
      hand: []
    });

    expect(result.penalty).toBe(0);
  });

  it("calculates ungrouped card points", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "loser",
      hand: [
        getCard("A"),
        getCard("5"),
        getCard("10")
      ]
    });

    expect(result.penalty).toBe(25);
  });

  it("caps penalty at 80", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "loser",
      hand: Array(10).fill(getCard("K"))
    });

    expect(result.penalty).toBe(80);
  });

  it("applies first-drop penalty", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "first-drop",
      hand: []
    });

    expect(result.penalty).toBe(20);
  });

  it("applies middle-drop penalty", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "middle-drop",
      hand: []
    });

    expect(result.penalty).toBe(40);
  });

  it("applies invalid declaration penalty", () => {
    const result = calculatePlayerPenalty({
      playerId: "player-1",
      result: "invalid-declaration",
      hand: []
    });

    expect(result.penalty).toBe(80);
  });
});
