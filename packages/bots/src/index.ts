import { selectMandatoryHand, shuffle } from '@nobles-and-knaves/engine';
import type {
  Card,
  GameAction,
  getPlayerView,
} from '@nobles-and-knaves/engine';

export type PlayerView = ReturnType<typeof getPlayerView>;
export type BotDecision = { action: GameAction; seed: number };
export type Bot = (view: PlayerView, seed: number) => BotDecision;

function random(view: PlayerView, seed: number): BotDecision {
  const { items, state } = shuffle(view.actions, seed);
  const action = items[0];
  if (!action) throw new RangeError('The bot has no legal actions');
  return { action, seed: state };
}

function rankCounts(cards: readonly Card[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of cards)
    counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  return counts;
}

function heuristic(view: PlayerView, seed: number): BotDecision {
  const first = view.actions[0];
  if (!first) throw new RangeError('The bot has no legal actions');
  let action = first;
  if (first.type === 'discard') {
    const best = selectMandatoryHand(view.hand);
    const counts = rankCounts(view.hand);
    const keepMadeHand =
      best.vp > 0 ||
      best.category === 'straight-flush' ||
      best.category === 'flush' ||
      best.category === 'straight';
    const protectedIds = new Set(
      keepMadeHand
        ? best.selectedIds
        : view.hand
            .filter((card) => (counts.get(card.rank) ?? 0) > 1)
            .map((card) => card.id),
    );
    if (!keepMadeHand) {
      const highest = view.hand.reduce((a, b) => (a.rank >= b.rank ? a : b));
      protectedIds.add(highest.id);
    }
    for (const candidate of view.actions) {
      if (
        candidate.type === 'discard' &&
        action.type === 'discard' &&
        candidate.cards.length > action.cards.length &&
        candidate.cards.every((id) => !protectedIds.has(id))
      ) {
        action = candidate;
      }
    }
  } else {
    const counts = rankCounts([
      ...view.hand,
      ...view.players[view.player].discard,
    ]);
    const known =
      first.type === 'steal'
        ? [
            ...(view.showdown?.revealed.nobles ?? []),
            ...(view.showdown?.revealed.knaves ?? []),
          ]
        : [...view.hand, ...view.players[view.player].discard];
    let best = -Infinity;
    for (const candidate of view.actions) {
      if (candidate.type === 'discard' || candidate.card === null) continue;
      const card = known.find((knownCard) => knownCard.id === candidate.card);
      if (!card) continue;
      const matches = counts.get(card.rank) ?? 0;
      const score =
        first.type === 'steal'
          ? matches * 15 + card.rank
          : -matches * 15 - card.rank;
      if (score > best) {
        best = score;
        action = candidate;
      }
    }
  }
  return { action, seed };
}

export const strategies = Object.freeze({
  'random-v1': random,
  'heuristic-v1': heuristic,
});
export type Strategy = keyof typeof strategies;
