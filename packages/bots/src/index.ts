import {
  captureTarget,
  compareShowdownHands,
  fiveCardHands,
  isCapture,
  opponent,
  selectBestHand,
  shuffle,
  showdownOrder,
} from '@pirate-poker/engine';
import type { Card, GameAction, getPlayerView } from '@pirate-poker/engine';

export type PlayerView = ReturnType<typeof getPlayerView>;
export type BotDecision = { action: GameAction; seed: number };
export type Bot = (view: PlayerView, seed: number) => BotDecision;

function random(view: PlayerView, seed: number): BotDecision {
  const { items, state } = shuffle(view.actions, seed);
  const action = items[0];
  if (!action) throw new RangeError('The bot has no legal actions');
  return { action, seed: state };
}

function heuristic(view: PlayerView, seed: number): BotDecision {
  const first = view.actions[0];
  if (!first) throw new RangeError('The bot has no legal actions');
  const { hand, player, standing } = view;
  const captures = hand.filter((card) => isCapture(card, player));
  const own = view.players[player];
  let action: GameAction;

  if (view.turn.phase === 'challenge') {
    const best = selectBestHand(hand);
    const chaseCapture = own.captures >= captureTarget && captures.length >= 2;
    const canBeat = compareShowdownHands(best, standing!.hand) > 0;
    const canImprove =
      own.drawCount > 0 && standing!.hand.category !== 'straight-flush';
    action = {
      type: canBeat || chaseCapture || canImprove ? 'play' : 'fold',
      player,
    };
  } else if (view.turn.phase === 'swap') {
    const best = selectBestHand(hand);
    const madeHand =
      showdownOrder.indexOf(best.category) <=
        showdownOrder.indexOf('straight') ||
      (standing && compareShowdownHands(best, standing.hand) > 0);
    const suggested = madeHand
      ? hand.filter((card) => best.selectedIds.includes(card.id))
      : hand.filter((card) =>
          hand.some(
            (other) => card.id !== other.id && card.rank === other.rank,
          ),
        );
    const keep =
      own.captures >= captureTarget && captures.length >= 2
        ? captures
        : suggested;
    const cards = hand
      .filter((card) => !keep.includes(card))
      .slice(0, own.drawCount)
      .map((card) => card.id);
    action = { type: 'swap', player, cards };
  } else if (view.turn.phase === 'show') {
    const ordered = fiveCardHands(hand).sort(compareShowdownHands).reverse();
    const shown = standing
      ? ordered
          .filter(
            (candidate) => compareShowdownHands(candidate, standing.hand) > 0,
          )
          .at(-1)
      : undefined;
    const best = ordered[0]!;
    const opening =
      !standing &&
      showdownOrder.indexOf(best.category) <= showdownOrder.indexOf('straight')
        ? ordered
            .filter((candidate) => candidate.category === best.category)
            .at(-1)
        : undefined;
    action = {
      type: 'show',
      player,
      cards: (shown ?? opening ?? best).selectedIds,
    };
  } else {
    const known =
      view.turn.phase === 'steal'
        ? (view.roundEnd?.revealed ?? [])
        : [...hand, ...own.discard];
    const score = (card: Card) =>
      hand.filter((other) => other.rank === card.rank && other.id !== card.id)
        .length *
        15 +
      card.rank;
    const candidates = view.actions.filter(
      (candidate) => 'card' in candidate && candidate.card !== null,
    );
    candidates.sort((a, b) => {
      const find = (candidate: GameAction) =>
        known.find(
          (card) => 'card' in candidate && card.id === candidate.card,
        )!;
      return (
        (view.turn.phase === 'steal' ? -1 : 1) *
        (score(find(a)) - score(find(b)))
      );
    });
    action = candidates[0] ?? first;
    if (
      view.turn.phase === 'trash' &&
      own.deckSize + 2 < view.players[opponent(player)].deckSize &&
      own.captures < 2
    )
      action = first;
  }
  return { action, seed };
}

export const strategies = Object.freeze({
  'random-v1': random,
  'heuristic-v1': heuristic,
});
export type Strategy = keyof typeof strategies;
