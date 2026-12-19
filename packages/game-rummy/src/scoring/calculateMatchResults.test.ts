
import { describe, expect, it } from "vitest";
import { createRummyGame } from "../game/createGame";
import { calculateMatchResults } from "./calculateMatchResults";

describe("calculateMatchResults", () => {
  const players = [
    { id: "p1", name: "Player 1" },
    { id: "p2", name: "Player 2" },
  ];

  it("calculates results for all players", () => {
    const game = createRummyGame(players, "7");

    const finishedGame = {
      ...game,
      phase: "finished" as const,
      winnerId: "p1",
    };

    const result = calculateMatchResults(finishedGame);

    expect(result.gameId).toBe(game.gameId);
    expect(result.winnerId).toBe("p1");
    expect(result.totalPlayers).toBe(2);
    expect(result.scores).toHaveLength(2);
  });

  it("gives the winner zero penalty", () => {
    const game = createRummyGame(players, "7");

    const result = calculateMatchResults({
      ...game,
      phase: "finished",
      winnerId: "p1",
    });

    expect(
      result.scores.find(score => score.playerId === "p1")?.penalty
    ).toBe(0);
  });

  it("includes invalid declaration penalties", () => {
    const game = createRummyGame(players, "7");

    const result = calculateMatchResults({
      ...game,
      phase: "finished",
      winnerId: "p1",
      invalidDeclarations: [
        {
          playerId: "p2",
          turnNumber: 1,
          penalty: 80,
          reason: "Invalid declaration",
        },
      ],
    });

    expect(
      result.scores.find(score => score.playerId === "p2")?.penalty
    ).toBe(80);
  });

  it("rejects unfinished games", () => {
    const game = createRummyGame(players, "7");

    expect(() => calculateMatchResults(game)).toThrow(
      "Cannot calculate results before the game finishes"
    );
  });
});
