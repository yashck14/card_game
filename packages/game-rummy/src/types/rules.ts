
export interface RummyRules {
  minPlayers: number;
  maxPlayers: number;
  cardsPerPlayer: number;
  invalidDeclarationPenalty: number;
  maxPenalty: number;
  firstDropPenalty: number;
  middleDropPenalty: number;
}

export const DEFAULT_RUMMY_RULES: RummyRules = {
  minPlayers: 2,
  maxPlayers: 6,
  cardsPerPlayer: 13,
  invalidDeclarationPenalty: 80,
  maxPenalty: 80,
  firstDropPenalty: 20,
  middleDropPenalty: 40,
};
