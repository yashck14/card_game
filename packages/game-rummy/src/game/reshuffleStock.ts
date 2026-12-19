
import type { RummyCard } from "../types/rummy";
import { shuffleRummyCards } from "../deck/shuffleRummyCards";

export interface ReshuffledPiles {
  drawPile: RummyCard[];
  discardPile: RummyCard[];
}

export function reshuffleStock(
  drawPile: RummyCard[],
  discardPile: RummyCard[]
): ReshuffledPiles {
  if (drawPile.length > 0) {
    return { drawPile, discardPile };
  }

  if (discardPile.length <= 1) {
    throw new Error("Not enough cards to reshuffle the stock pile");
  }

  const topDiscard = discardPile[discardPile.length - 1]!;

  const cardsToShuffle = discardPile.slice(0, -1);

  return {
    drawPile: shuffleRummyCards(cardsToShuffle),
    discardPile: [topDiscard],
  };
}

