export const suits = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

export type Suit = (typeof suits)[number];
export type Rank = (typeof ranks)[number];
export type CardId = `${Suit}-${Rank}`;

export interface Card {
  readonly id: CardId;
  readonly suit: Suit;
  readonly rank: Rank;
}

export function createStandardDeck(): Card[] {
  return suits.flatMap((suit) =>
    ranks.map((rank): Card => ({ id: `${suit}-${rank}`, suit, rank })),
  );
}

export function cardColor(card: Card): 'red' | 'black' {
  return card.suit === 'diamonds' || card.suit === 'hearts' ? 'red' : 'black';
}
