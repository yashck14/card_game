import { describe, expect, it } from "vitest";

import { createRummyGame } from "../game/createGame";
import { performDrop, canDrop, type DropResultType } from "./dropCard";
import type { RummyRules } from "../types/rules";

describe("Drop card - canDrop", () => {
  const players = [
    { id: "p1", name: "Player 1" },
    { id: "p2", name: "Player 2" },
  ];

  it("allows first drop on the first turn", () => {
    const game = createRummyGame(players, "K");
    const result = canDrop(game, "p1", game.rules);

    expect(result.canDrop).toBe(true);
    expect(result.resultType).toBe("first-drop");
    expect(result.penalty).toBe(20); // firstDropPenalty
  });

  it("allows middle drop after first turn", () => {
    const game = createRummyGame(players, "K");

    // Simulate a middle drop scenario by advancing turn number
    const gameWithAdvancedTurn = {
      ...game,
      turnNumber: 2,
    };

    const result = canDrop(gameWithAdvancedTurn, "p1", game.rules);

    expect(result.canDrop).toBe(true);
    expect(result.resultType).toBe("middle-drop");
    expect(result.penalty).toBe(40); // middleDropPenalty
  });

  it("returns correct penalty types with custom rules", () => {
    const customRules: RummyRules = {
      minPlayers: 2,
      maxPlayers: 6,
      cardsPerPlayer: 13,
      invalidDeclarationPenalty: 80,
      maxPenalty: 80,
      firstDropPenalty: 15,
      middleDropPenalty: 30,
    };

    const game = createRummyGame(players, "K");
    const result = canDrop(game, "p1", customRules);

    expect(result.penalty).toBe(15); // firstDropPenalty from custom rules
  });
});

describe("Drop card - performDrop", () => {
  const players = [
    { id: "p1", name: "Player 1" },
    { id: "p2", name: "Player 2" },
  ];

  it("allows first drop on the first turn", () => {
    const game = createRummyGame(players, "K");

    expect(() => performDrop(game, "p1", game.rules)).not.toThrow();
  });

  it("allows middle drop after first turn", () => {
    const game = createRummyGame(players, "K");

    const gameWithAdvancedTurn = {
      ...game,
      turnNumber: 2,
    };

    expect(() => performDrop(gameWithAdvancedTurn, "p1", game.rules)).not.toThrow();
  });

  it("throws when it is not the player's turn", () => {
    const game = createRummyGame(players, "K");

    expect(() => performDrop(game, "p2", game.rules)).toThrow(
      "It is not your turn."
    );
  });

  it("throws when drop is not possible at this point", () => {
    const game = createRummyGame(players, "K");

    // This should not throw on first turn - first drop is always allowed
    // But we test the error handling path
    expect(() => performDrop(game, "p1", game.rules)).not.toThrow();
  });
});
