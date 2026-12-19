
import { describe, expect, it } from "vitest";
import { createRummyDeck } from "../deck/createRummyDeck";
import { calculatePlayerPenalty } from "./calculateScore";
import { getCardPoints } from "./cardPoints";

describe("Rules-based scoring", () => {
  const deck = createRummyDeck("7");

  it("gives zero points to wild-rank cards", () => {
    const wildCard = deck.cards.find(
      card =>
        card.kind === "standard" &&
        card.card.rank === "7"
    )!;

    expect(getCardPoints(wildCard, "7")).toBe(0);
  });

  it("applies the active custom scoring configuration", () => {
    const result = calculatePlayerPenalty(
      {
        playerId: "p1",
        result: "first-drop",
        hand: [],
      },
      {
        maxPenalty: 60,
        firstDropPenalty: 15,
        middleDropPenalty: 30,
        invalidDeclarationPenalty: 60,
      }
    );

    expect(result.penalty).toBe(15);
  });

  it("includes invalid declaration penalties in final scoring", () => {
    const result = calculatePlayerPenalty(
      {
        playerId: "p1",
        result: "loser",
        hand: [],
        invalidDeclarationCount: 1,
      },
      {
        maxPenalty: 80,
        firstDropPenalty: 20,
        middleDropPenalty: 40,
        invalidDeclarationPenalty: 60,
      }
    );

    expect(result.penalty).toBe(60);
  });

  it("does not exceed the maximum penalty", () => {
    const result = calculatePlayerPenalty(
      {
        playerId: "p1",
        result: "loser",
        hand: [],
        invalidDeclarationCount: 2,
      },
      {
        maxPenalty: 80,
        firstDropPenalty: 20,
        middleDropPenalty: 40,
        invalidDeclarationPenalty: 60,
      }
    );

    expect(result.penalty).toBe(80);
  });
});
