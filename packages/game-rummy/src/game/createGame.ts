
import type { Rank } from "@card-platform/game-core";

import { createRummyDeck } from "../deck/createRummyDeck";
import { shuffleRummyCards } from "../deck/shuffleRummyCards";

import {
  DEFAULT_RUMMY_RULES,
  type RummyRules,
} from "../types/rules";

import type {
  NewGamePlayer,
  RummyGameState
} from "../types/game";

import type { RummyCard } from "../types/rummy";


export function createRummyGame(
  players: NewGamePlayer[],
  wildRank?: Rank,
  gameId = "rummy-game",
  rules: RummyRules = DEFAULT_RUMMY_RULES
): RummyGameState {
  if (
    players.length < rules.minPlayers ||
    players.length > rules.maxPlayers
  ) {
    throw new Error(
      `Rummy requires ${rules.minPlayers} to ${rules.maxPlayers} players`
    );
  }

  if (new Set(players.map(player => player.id)).size !== players.length) {
    throw new Error("Player IDs must be unique.");
  }

  const deckResult = createRummyDeck(wildRank);
  const shuffled = shuffleRummyCards(deckResult.cards);

  const hands: RummyCard[][] = players.map(() => []);

  let cardIndex = 0;

  // Deal 13 cards to each player, one card per round.
  for (let round = 0; round < rules.cardsPerPlayer; round++) {
    for (let playerIndex = 0; playerIndex < players.length; playerIndex++) {
      hands[playerIndex]!.push(shuffled[cardIndex++]!);
    }
  }

  const remainingCards = shuffled.slice(cardIndex);
  const firstDiscard = remainingCards.pop();

  if (!firstDiscard) {
    throw new Error("Unable to initialize the discard pile.");
  }

  return {
    gameId,
    players: players.map((player, index) => ({
      ...player,
      hand: hands[index]!
    })),
    wildRank: deckResult.wildRank,
    drawPile: remainingCards,
    discardPile: [firstDiscard],
    currentPlayerIndex: 0,
    phase: "draw",
    turnNumber: 1,
    winnerId: null,
    invalidDeclarations: [],
    rules,
  };
}
