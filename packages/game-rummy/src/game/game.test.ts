
import { describe, expect, it } from "vitest";

import {
  createRummyGame,
  drawCard,
  discardCard
} from "../index";

const players = [
  { id: "p1", name: "Player 1" },
  { id: "p2", name: "Player 2" }
];

function getCardId(card: {
  kind: "standard" | "printed-joker";
  id?: string;
  card?: { id: string };
}): string {
  return card.kind === "standard"
    ? card.card!.id
    : card.id!;
}

describe("Rummy game lifecycle", () => {

it("reshuffles the discard pile when the stock is empty", () => {
  const state = createRummyGame([
    { id: "p1", name: "Player 1" },
    { id: "p2", name: "Player 2" },
  ]);

  const availableCards = [
    ...state.drawPile,
    ...state.discardPile,
  ];

  const newState = {
    ...state,
    drawPile: [],
    discardPile: availableCards.slice(0, 4),
  };

  const topDiscard = newState.discardPile[3]!;

  const result = drawCard(newState, "p1", "stock");

  expect(result.phase).toBe("discard");
  expect(result.players[0]!.hand).toHaveLength(14);
  expect(result.drawPile).toHaveLength(2);
  expect(result.discardPile).toEqual([topDiscard]);
});

  it("creates a game and deals 13 cards to each player", () => {
    const game = createRummyGame(players, "K", "test-game");

    expect(game.players).toHaveLength(2);
    expect(game.players[0]!.hand).toHaveLength(13);
    expect(game.players[1]!.hand).toHaveLength(13);
    expect(game.phase).toBe("draw");
    expect(game.wildRank).toBe("K");
  });

  it("starts with one card in the discard pile", () => {
    const game = createRummyGame(players, "K");

    expect(game.discardPile).toHaveLength(1);
  });

  it("starts with 81 cards in the stock for two players", () => {
    const game = createRummyGame(players, "K");

    expect(game.drawPile).toHaveLength(81);
  });

  it("allows the current player to draw a card", () => {
    const game = createRummyGame(players, "K");
    const updated = drawCard(game, "p1", "stock");

    expect(updated.players[0]!.hand).toHaveLength(14);
    expect(updated.drawPile).toHaveLength(80);
    expect(updated.phase).toBe("discard");
  });

  it("allows the player to discard and advances the turn", () => {
    const game = createRummyGame(players, "K");
    const drawn = drawCard(game, "p1", "stock");

    const cardId = getCardId(drawn.players[0]!.hand[0]!);
    const updated = discardCard(drawn, "p1", cardId);

    expect(updated.players[0]!.hand).toHaveLength(13);
    expect(updated.discardPile).toHaveLength(2);
    expect(updated.currentPlayerIndex).toBe(1);
    expect(updated.phase).toBe("draw");
    expect(updated.turnNumber).toBe(2);
  });

  it("rejects a player trying to draw out of turn", () => {
    const game = createRummyGame(players, "K");

    expect(() => drawCard(game, "p2", "stock")).toThrow(
      "It is not your turn."
    );
  });

  it("rejects discarding before drawing", () => {
    const game = createRummyGame(players, "K");

    expect(() =>
      discardCard(game, "p1", getCardId(game.players[0]!.hand[0]!))
    ).toThrow("You must draw a card before discarding.");
  });

  it("rejects an invalid player count", () => {
    expect(() =>
      createRummyGame([{ id: "p1", name: "Player 1" }])
    ).toThrow("Rummy requires 2 to 6 players");
  });
});
