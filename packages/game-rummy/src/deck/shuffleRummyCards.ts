
import type { RummyCard } from "../types/rummy";

export function shuffleRummyCards(cards: RummyCard[]): RummyCard[] {
  const shuffled = [...cards];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    const current = shuffled[i]!;
    const random = shuffled[j]!;

    shuffled[i] = random;
    shuffled[j] = current;
  }

  return shuffled;
}
