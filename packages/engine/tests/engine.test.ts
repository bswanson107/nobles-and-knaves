import { describe, expect, it } from 'vitest';
import {
  cardColor,
  compareShowdownHands,
  createStandardDeck,
  evaluateHand,
  selectBestHand,
  shuffle,
} from '../src/index.js';
import type { CardId } from '../src/index.js';

const deck = createStandardDeck();
const cards = (...ids: CardId[]) =>
  ids.map((id) => deck.find((card) => card.id === id)!);

describe('standard deck and shuffle', () => {
  it('contains 52 unique cards split evenly by color', () => {
    expect(new Set(deck.map((card) => card.id)).size).toBe(52);
    expect(deck.filter((card) => cardColor(card) === 'red')).toHaveLength(26);
  });

  it('preserves the deck and supports deterministic continuation', () => {
    const original = [...deck];
    const first = shuffle(deck, 1);
    expect(first).toEqual(shuffle(deck, 1));
    expect(deck).toEqual(original);
    expect(new Set(first.items)).toEqual(new Set(deck));
    expect(first.items).not.toEqual(deck);
    expect(shuffle(deck, first.state).items).not.toEqual(first.items);
    expect(shuffle([1, 2, 3, 4], 1)).toEqual({
      items: [2, 3, 4, 1],
      state: 2647435461,
    });
    for (const seed of [0, -1, 2 ** 32, 1.5, NaN]) {
      expect(() => shuffle(deck, seed)).toThrow(RangeError);
    }
  });
});

describe('five-card evaluation', () => {
  const straights = [
    [14, 2, 3, 4, 5],
    ...Array.from({ length: 9 }, (_, i) =>
      Array.from({ length: 5 }, (_, j) => i + j + 2),
    ),
  ];
  it.each(straights.map((ranks, i) => [i + 5, ranks] as const))(
    'uses %i-high for a straight and straight flush',
    (high, ranks) => {
      for (const flush of [false, true]) {
        const hand = evaluateHand(
          cards(
            ...ranks.map(
              (rank, i) =>
                `${!flush && i === 0 ? 'diamonds' : 'hearts'}-${rank}` as CardId,
            ),
          ),
        );
        expect(hand.category).toBe(flush ? 'straight-flush' : 'straight');
        expect(hand.tiebreak).toEqual([high]);
      }
    },
  );
  it('rejects circular wraps and treats an ordinary flush as high card', () => {
    const wrap = evaluateHand(
      cards('clubs-13', 'clubs-14', 'spades-2', 'clubs-3', 'clubs-4'),
    );
    const flush = evaluateHand(
      cards('clubs-2', 'clubs-4', 'clubs-7', 'clubs-9', 'clubs-14'),
    );
    const straight = evaluateHand(
      cards('hearts-2', 'clubs-3', 'clubs-4', 'clubs-5', 'clubs-6'),
    );
    expect(wrap.category).toBe('high-card');
    expect(flush.category).toBe('high-card');
    expect(compareShowdownHands(straight, flush)).toBe(1);
  });

  it.each([
    [
      'four-of-a-kind',
      [9, 14],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-9', 'hearts-14'),
    ],
    [
      'full-house',
      [9, 14],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-14', 'hearts-14'),
    ],
    [
      'three-of-a-kind',
      [9, 14, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-5', 'hearts-14'),
    ],
    [
      'two-pair',
      [14, 9, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-14', 'spades-14', 'hearts-5'),
    ],
    [
      'one-pair',
      [9, 14, 12, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-14', 'spades-12', 'hearts-5'),
    ],
    [
      'high-card',
      [14, 13, 12, 4, 2],
      cards('hearts-14', 'hearts-13', 'hearts-12', 'hearts-4', 'hearts-2'),
    ],
    [
      'high-card',
      [14, 13, 12, 4, 2],
      cards('hearts-14', 'hearts-13', 'hearts-12', 'diamonds-4', 'hearts-2'),
    ],
  ] as const)(
    'classifies %s and assigns tiebreakers',
    (category, tiebreak, hand) => {
      expect(evaluateHand(hand)).toMatchObject({ category, tiebreak });
    },
  );

  it('rejects wrong sizes and duplicate cards', () => {
    expect(() => evaluateHand(deck.slice(0, 4))).toThrow(RangeError);
    expect(() => evaluateHand(Array(5).fill(deck[0]))).toThrow(RangeError);
    expect(() => selectBestHand(deck.slice(0, 8))).toThrow(RangeError);
  });
});

describe('best-hand advice and showdown', () => {
  it('selects a straight flush over an available lower category', () => {
    const hand = selectBestHand(
      cards(
        'clubs-2',
        'clubs-3',
        'clubs-4',
        'clubs-5',
        'clubs-6',
        'spades-6',
        'hearts-6',
      ),
    );
    expect(hand.category).toBe('straight-flush');
  });

  it('compares kickers and ignores suits', () => {
    const a = evaluateHand(
      cards('clubs-9', 'diamonds-9', 'hearts-14', 'spades-12', 'hearts-5'),
    );
    const tie = evaluateHand(
      cards('hearts-9', 'spades-9', 'clubs-14', 'diamonds-12', 'clubs-5'),
    );
    const weaker = evaluateHand(
      cards('hearts-9', 'spades-9', 'clubs-14', 'diamonds-12', 'clubs-4'),
    );
    expect(compareShowdownHands(a, tie)).toBe(0);
    expect(compareShowdownHands(a, weaker)).toBe(1);
  });
});
