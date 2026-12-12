import type { Card, CardId } from './cards.js';

export const showdownOrder = [
  'straight-flush',
  'four-of-a-kind',
  'full-house',
  'straight',
  'flush',
  'three-of-a-kind',
  'two-pair',
  'one-pair',
  'high-card',
] as const;

export type HandCategory = (typeof showdownOrder)[number];

export interface EvaluatedHand {
  readonly category: HandCategory;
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
  const straightHigh =
    ranks.join(',') === '14,5,4,3,2'
      ? 5
      : ranks.every((rank, index) => rank === ranks[0]! - index)
        ? ranks[0]!
        : 0;
  const selectedIds = cards.map((card) => card.id).sort();

  function result(
    category: HandCategory,
    tiebreak: readonly number[],
  ): EvaluatedHand {
    return { category, tiebreak, selectedIds };
  }

  if (straightHigh > 0 && flush)
    return result('straight-flush', [straightHigh]);
  if (pattern === '41') return result('four-of-a-kind', groupedRanks);
  if (pattern === '32') return result('full-house', groupedRanks);
  if (flush) return result('flush', ranks);
  if (straightHigh > 0) return result('straight', [straightHigh]);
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

export function selectBestHand(cards: readonly Card[]): EvaluatedHand {
  validateCards(cards, 7);
  return fiveCardHands(cards).reduce((best, candidate) =>
    compareShowdownHands(candidate, best) > 0 ? candidate : best,
  );
}

export function fiveCardHands(cards: readonly Card[]): EvaluatedHand[] {
  validateCards(cards, 7);
  const ordered = [...cards].sort((a, b) => a.id.localeCompare(b.id));
  return ordered.flatMap((_, first) =>
    ordered
      .slice(first + 1)
      .map((_, offset) =>
        classify(
          ordered.filter(
            (_, index) => index !== first && index !== first + offset + 1,
          ),
        ),
      ),
  );
}
