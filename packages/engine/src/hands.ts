import type { Card, CardId } from './cards.js';

const selectionOrder = [
  'four-of-a-kind',
  'full-house',
  'three-of-a-kind',
  'straight-flush',
  'flush',
  'straight',
  'two-pair',
  'one-pair',
  'high-card',
] as const;

export type HandCategory = (typeof selectionOrder)[number];

export const showdownOrder: readonly HandCategory[] = [
  'straight-flush',
  'flush',
  'straight',
  'two-pair',
  'one-pair',
  'high-card',
  'three-of-a-kind',
  'full-house',
  'four-of-a-kind',
];

export const handPoints: Readonly<Record<HandCategory, number>> = {
  'straight-flush': 0,
  flush: 0,
  straight: 0,
  'two-pair': 0,
  'one-pair': 0,
  'high-card': 0,
  'three-of-a-kind': 1,
  'full-house': 2,
  'four-of-a-kind': 3,
};

const straightOrder = [
  '14,13,12,11,10',
  '14,13,12,11,2',
  '14,13,12,3,2',
  '14,13,4,3,2',
  '14,5,4,3,2',
  '13,12,11,10,9',
  '12,11,10,9,8',
  '11,10,9,8,7',
  '10,9,8,7,6',
  '9,8,7,6,5',
  '8,7,6,5,4',
  '7,6,5,4,3',
  '6,5,4,3,2',
];

export interface EvaluatedHand {
  readonly category: HandCategory;
  readonly vp: number;
  readonly tiebreak: readonly number[];
  readonly selectedIds: readonly CardId[];
}

function validateCards(cards: readonly Card[], size: number): void {
  if (
    cards.length !== size ||
    new Set(cards.map((card) => card.id)).size !== size
  ) {
    throw new RangeError(`Expected ${size} distinct cards`);
  }
}

function classify(cards: readonly Card[]): EvaluatedHand {
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);

  const groups = [...counts].sort(
    ([rankA, countA], [rankB, countB]) => countB - countA || rankB - rankA,
  );
  const pattern = groups.map(([, count]) => count).join('');
  const groupedRanks = groups.map(([rank]) => rank);
  const flush = cards.every((card) => card.suit === cards[0]!.suit);
  const straightIndex = straightOrder.indexOf(ranks.join(','));
  const straightStrength = straightOrder.length - straightIndex;
  const selectedIds = cards.map((card) => card.id).sort();

  function result(
    category: HandCategory,
    tiebreak: readonly number[],
  ): EvaluatedHand {
    return { category, tiebreak, vp: handPoints[category], selectedIds };
  }

  if (straightIndex >= 0 && flush)
    return result('straight-flush', [straightStrength]);
  if (pattern === '41') return result('four-of-a-kind', groupedRanks);
  if (pattern === '32') return result('full-house', groupedRanks);
  if (flush) return result('flush', ranks);
  if (straightIndex >= 0) return result('straight', [straightStrength]);
  if (pattern === '311') return result('three-of-a-kind', groupedRanks);
  if (pattern === '221') return result('two-pair', groupedRanks);
  if (pattern === '2111') return result('one-pair', groupedRanks);
  return result('high-card', ranks);
}

export function evaluateHand(cards: readonly Card[]): EvaluatedHand {
  validateCards(cards, 5);
  return classify(cards);
}

function compare(
  a: EvaluatedHand,
  b: EvaluatedHand,
  order: readonly HandCategory[],
): number {
  const categoryDifference =
    order.indexOf(b.category) - order.indexOf(a.category);
  if (categoryDifference !== 0) return Math.sign(categoryDifference);
  for (const [index, rank] of a.tiebreak.entries()) {
    const difference = rank - b.tiebreak[index]!;
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

/** Positive when a wins, negative when b wins, zero for an exact tie. */
export function compareShowdownHands(
  a: EvaluatedHand,
  b: EvaluatedHand,
): number {
  return compare(a, b, showdownOrder);
}

export function selectMandatoryHand(cards: readonly Card[]): EvaluatedHand {
  validateCards(cards, 7);
  const ordered = [...cards].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  let best: EvaluatedHand | undefined;
  for (let first = 0; first < ordered.length - 1; first++) {
    for (let second = first + 1; second < ordered.length; second++) {
      const hand = classify(
        ordered.filter((_, index) => index !== first && index !== second),
      );
      const strength = best ? compare(hand, best, selectionOrder) : 1;
      if (
        strength > 0 ||
        (strength === 0 && hand.selectedIds.join() < best!.selectedIds.join())
      ) {
        best = hand;
      }
    }
  }
  return best!;
}
