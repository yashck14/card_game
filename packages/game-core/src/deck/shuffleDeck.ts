
import type { Card } from "../types/card";

export function shuffleDeck(cards: Card[]): Card[] {
  const shuffled = [...cards];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    const currentCard = shuffled[i]!;
    const randomCard = shuffled[j]!;

    shuffled[i] = randomCard;
    shuffled[j] = currentCard;
  }

  return shuffled;
}
