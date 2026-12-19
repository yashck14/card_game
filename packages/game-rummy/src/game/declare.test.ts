
import { describe, expect, it } from "vitest";
import { declareWinner } from "./declare";
import type { RummyGameState } from "../types/game";
import { createRummyDeck } from "../deck/createRummyDeck";

describe("declareWinner", () => {
  it("rejects declaration when it is not the player's turn", () => {
    const deck = createRummyDeck("7");
    const state: RummyGameState = {
      rules: {
        minPlayers: 2,
        maxPlayers: 6,
        cardsPerPlayer: 13,
        invalidDeclarationPenalty: 80,
        maxPenalty: 80,
        firstDropPenalty: 20,
        middleDropPenalty: 40,
      },
      gameId: "test",
      players: [
        { id: "p1", name: "Player 1", hand: [] },
        { id: "p2", name: "Player 2", hand: [] },
      ],
      wildRank: "7",
      drawPile: deck.cards,
      discardPile: [],
      currentPlayerIndex: 0,
      phase: "draw",
      turnNumber: 1,
      winnerId: null,
      invalidDeclarations: [],
    };
    
    expect(() => declareWinner(state, "p2")).toThrow(
      "It is not your turn"
    );
  });
  
  it("applies penalty and passes the turn after invalid declaration", () => {
    const deck = createRummyDeck("7");
    
    const invalidHand = deck.cards.slice(0, 13).map((_, index) => ({
      kind: "standard" as const,
      card: {
        id: `invalid-${index}`,
        rank: "2" as const,
        suit: "hearts" as const,
      },
      deckNumber: 1,
    }));
    
    const state: RummyGameState = {
      rules: {
        minPlayers: 2,
        maxPlayers: 6,
        cardsPerPlayer: 13,
        invalidDeclarationPenalty: 80,
        maxPenalty: 80,
        firstDropPenalty: 20,
        middleDropPenalty: 40,
      },
      gameId: "test",
      players: [
        { id: "p1", name: "Player 1", hand: invalidHand },
        { id: "p2", name: "Player 2", hand: [] },
      ],
      wildRank: "7",
      drawPile: deck.cards.slice(13),
      discardPile: [],
      currentPlayerIndex: 0,
      phase: "draw",
      turnNumber: 1,
      winnerId: null,
      invalidDeclarations: [],
    };

    const result = declareWinner(state, "p1");

    expect(result.phase).toBe("draw");
    expect(result.winnerId).toBeNull();
    expect(result.currentPlayerIndex).toBe(1);
    expect(result.turnNumber).toBe(2);
    expect(result.invalidDeclarations).toHaveLength(1);

    expect(result.invalidDeclarations[0]).toEqual({
      playerId: "p1",
      turnNumber: 1,
      penalty: 80,
      reason: expect.any(String),
    });
  });
});
