
import { describe, expect, it } from "vitest";
import { DEFAULT_RUMMY_RULES } from "./rules";

describe("DEFAULT_RUMMY_RULES", () => {
  it("has the expected default configuration", () => {
    expect(DEFAULT_RUMMY_RULES).toEqual({
      minPlayers: 2,
      maxPlayers: 6,
      cardsPerPlayer: 13,
      invalidDeclarationPenalty: 80,
      maxPenalty: 80,
      firstDropPenalty: 20,
      middleDropPenalty: 40,
    });
  });

  it("has valid player limits", () => {
    expect(DEFAULT_RUMMY_RULES.minPlayers).toBeLessThanOrEqual(
      DEFAULT_RUMMY_RULES.maxPlayers
    );
  });
});
