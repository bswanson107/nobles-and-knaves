import { cardColor } from '@nobles-and-knaves/engine';
import type { Card, Player } from '@nobles-and-knaves/engine';

const suitSymbols = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };
const faceRanks: Record<number, string> = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};
const fullRanks: Record<number, string> = {
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export function cardDisplay(card: Card) {
  return {
    rank: faceRanks[card.rank] ?? String(card.rank),
    suit: suitSymbols[card.suit],
    label: `${fullRanks[card.rank] ?? card.rank} of ${card.suit}`,
    red: cardColor(card) === 'red',
  };
}

export const faction: Record<Player, string> = {
  nobles: 'Nobles',
  knaves: 'Knaves',
};
