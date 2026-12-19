
import { describe, expect, it } from "vitest";
import { createRummyGame } from "./createGame";

describe("Rummy game configuration", () => {
  const players = [
    { id: "p1", name: "Player 1" },
    { id: "p2", name: "Player 2" },
  ];

  it("uses the default rules when no configuration is provided", () => {
    const game = createRummyGame(players);

    expect(game.rules.cardsPerPlayer).toBe(13);
    expect(game.players[0]!.hand).toHaveLength(13);
  });

  it("uses custom card count", () => {
    const customRules = {
      minPlayers: 2,
      maxPlayers: 6,
      cardsPerPlayer: 10,
      invalidDeclarationPenalty: 60,
      maxPenalty: 60,
      firstDropPenalty: 15,
      middleDropPenalty: 30,
    };

    const game = createRummyGame(
      players,
      "K",
      "custom-game",
      customRules
    );

    expect(game.players[0]!.hand).toHaveLength(10);
    expect(game.players[1]!.hand).toHaveLength(10);
    expect(game.rules.invalidDeclarationPenalty).toBe(60);
  });

  it("rejects player counts outside custom limits", () => {
    const customRules = {
      minPlayers: 3,
      maxPlayers: 6,
      cardsPerPlayer: 13,
      invalidDeclarationPenalty: 80,
      maxPenalty: 80,
      firstDropPenalty: 20,
      middleDropPenalty: 40,
    };

    expect(() =>
      createRummyGame(players, "K", "custom-game", customRules)
    ).toThrow();
  });
});
