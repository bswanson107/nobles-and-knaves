import { describe, expect, it } from 'vitest';
import {
  cardColor,
  compareShowdownHands,
  createStandardDeck,
  evaluateHand,
  selectMandatoryHand,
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
    [10, 11, 12, 13, 14],
    [11, 12, 13, 14, 2],
    [12, 13, 14, 2, 3],
    [13, 14, 2, 3, 4],
    [14, 2, 3, 4, 5],
    [9, 10, 11, 12, 13],
    [8, 9, 10, 11, 12],
    [7, 8, 9, 10, 11],
    [6, 7, 8, 9, 10],
    [5, 6, 7, 8, 9],
    [4, 5, 6, 7, 8],
    [3, 4, 5, 6, 7],
    [2, 3, 4, 5, 6],
  ];

  for (const [index, ranks] of straights.entries()) {
    it(`ranks straight and straight flush ${index + 1}`, () => {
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
        expect(hand.tiebreak).toEqual([13 - index]);
        expect(hand.vp).toBe(0);
      }
    });
  }

  it.each([
    [
      'four-of-a-kind',
      3,
      [9, 14],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-9', 'hearts-14'),
    ],
    [
      'full-house',
      2,
      [9, 14],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-14', 'hearts-14'),
    ],
    [
      'three-of-a-kind',
      1,
      [9, 14, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-9', 'spades-5', 'hearts-14'),
    ],
    [
      'two-pair',
      0,
      [14, 9, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-14', 'spades-14', 'hearts-5'),
    ],
    [
      'one-pair',
      0,
      [9, 14, 12, 5],
      cards('clubs-9', 'diamonds-9', 'hearts-14', 'spades-12', 'hearts-5'),
    ],
    [
      'flush',
      0,
      [14, 13, 12, 4, 2],
      cards('hearts-14', 'hearts-13', 'hearts-12', 'hearts-4', 'hearts-2'),
    ],
    [
      'high-card',
      0,
      [14, 13, 12, 4, 2],
      cards('hearts-14', 'hearts-13', 'hearts-12', 'diamonds-4', 'hearts-2'),
    ],
  ] as const)(
    'classifies %s and assigns VP and tiebreakers',
    (category, vp, tiebreak, hand) => {
      expect(evaluateHand(hand)).toMatchObject({ category, vp, tiebreak });
    },
  );

  it('rejects wrong sizes and duplicate cards', () => {
    expect(() => evaluateHand(deck.slice(0, 4))).toThrow(RangeError);
    expect(() => evaluateHand(Array(5).fill(deck[0]))).toThrow(RangeError);
    expect(() => selectMandatoryHand(deck.slice(0, 8))).toThrow(RangeError);
  });
});

describe('mandatory selection and showdown', () => {
  it('selects a scoring hand over an available straight flush', () => {
    const hand = cards(
      'hearts-10',
      'hearts-11',
      'hearts-12',
      'hearts-13',
      'hearts-14',
      'clubs-14',
      'spades-14',
    );
    expect(selectMandatoryHand(hand)).toMatchObject({
      category: 'three-of-a-kind',
      vp: 1,
      tiebreak: [14, 13, 12],
    });
    expect(selectMandatoryHand([...hand].reverse())).toEqual(
      selectMandatoryHand(hand),
    );
  });

  it('selects quads over a full house but ranks them lower at showdown', () => {
    const quads = selectMandatoryHand(
      cards(
        'clubs-2',
        'diamonds-2',
        'hearts-2',
        'spades-2',
        'clubs-3',
        'diamonds-3',
        'hearts-3',
      ),
    );
    const fullHouse = evaluateHand(
      cards('clubs-4', 'diamonds-4', 'hearts-4', 'clubs-5', 'diamonds-5'),
    );
    expect(quads.category).toBe('four-of-a-kind');
    expect(compareShowdownHands(quads, fullHouse)).toBe(-1);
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
