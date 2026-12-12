import { cardColor, createStandardDeck } from './cards.js';
import type { Card, CardId } from './cards.js';
import {
  compareShowdownHands,
  evaluateHand,
  fiveCardHands,
  selectBestHand,
} from './hands.js';
import type { EvaluatedHand } from './hands.js';
import { shuffle } from './shuffle.js';

export const players = ['nobles', 'knaves'] as const;
export type Player = (typeof players)[number];
type ByPlayer<T> = Readonly<Record<Player, T>>;
const handSize = 7;
export const captureTarget = 5;

export interface GameConfig {
  readonly minimumDeckSize: number;
}
export const defaultGameConfig: GameConfig = Object.freeze({
  minimumDeckSize: 7,
});

interface PlayerZones {
  readonly hand: readonly Card[];
  readonly draw: readonly Card[];
  readonly discard: readonly Card[];
  readonly captured: readonly Card[];
}
export type GameAction =
  | { readonly type: 'play' | 'fold'; readonly player: Player }
  | {
      readonly type: 'swap' | 'show';
      readonly player: Player;
      readonly cards: readonly CardId[];
    }
  | { readonly type: 'steal'; readonly player: Player; readonly card: CardId }
  | {
      readonly type: 'trash';
      readonly player: Player;
      readonly card: CardId | null;
    };

type Phase = 'challenge' | 'swap' | 'show' | 'steal' | 'trash';
type Turn =
  | { readonly phase: Phase; readonly active: Player }
  | { readonly phase: 'finished'; readonly active: null };

interface ShownHand {
  readonly player: Player;
  readonly cards: readonly Card[];
  readonly hand: EvaluatedHand;
}
interface RoundEnd {
  readonly winner: Player;
  readonly loser: Player;
  readonly reason: 'fold' | 'failed-challenge';
  readonly revealed: readonly Card[];
}
type PublicEvent =
  | { readonly type: 'round'; readonly round: number; readonly starter: Player }
  | {
      readonly type: 'show';
      readonly shown: ShownHand;
      readonly takesLead: boolean;
    }
  | { readonly type: 'swap'; readonly player: Player; readonly count: number }
  | { readonly type: 'round-end'; readonly end: RoundEnd }
  | {
      readonly type: 'steal' | 'trash';
      readonly player: Player;
      readonly card: Card;
    }
  | {
      readonly type: 'capture-win';
      readonly player: Player;
      readonly cards: readonly Card[];
    };

export interface GameState {
  readonly config: GameConfig;
  readonly round: number;
  readonly starter: Player;
  readonly turn: Turn;
  readonly zones: ByPlayer<PlayerZones>;
  readonly trash: readonly Card[];
  readonly rngState: number;
  readonly standing: ShownHand | null;
  readonly roundEnd: RoundEnd | null;
  readonly stealsRemaining: number;
  readonly result: {
    readonly winner: Player;
    readonly cards: readonly Card[];
  } | null;
  readonly history: readonly PublicEvent[];
}

export function opponent(player: Player): Player {
  return player === 'nobles' ? 'knaves' : 'nobles';
}

export function isCapture(card: Card, player: Player): boolean {
  return cardColor(card) !== (player === 'nobles' ? 'red' : 'black');
}

function owned(zones: PlayerZones): Card[] {
  return [...zones.hand, ...zones.draw, ...zones.discard, ...zones.captured];
}

function startRound(state: GameState): GameState {
  const nobles = shuffle(owned(state.zones.nobles), state.rngState);
  const knaves = shuffle(owned(state.zones.knaves), nobles.state);
  const deal = (cards: Card[]): PlayerZones => ({
    hand: cards.slice(0, handSize),
    draw: cards.slice(handSize),
    discard: [],
    captured: [],
  });
  const round = state.round + 1;
  const starter = opponent(state.starter);
  return {
    ...state,
    round,
    starter,
    turn: { phase: 'swap', active: starter },
    zones: { nobles: deal(nobles.items), knaves: deal(knaves.items) },
    rngState: knaves.state,
    standing: null,
    roundEnd: null,
    stealsRemaining: 0,
    history: [...state.history, { type: 'round', round, starter }],
  };
}

export function createGame(
  config: Partial<GameConfig>,
  seed: number,
): GameState {
  const settings = { ...defaultGameConfig, ...config };
  if (
    !Number.isInteger(settings.minimumDeckSize) ||
    settings.minimumDeckSize < handSize ||
    settings.minimumDeckSize > 26
  )
    throw new RangeError('Invalid minimum deck size');
  const deck = createStandardDeck();
  const initial = (player: Player): PlayerZones => ({
    hand: [],
    draw: deck.filter((card) => !isCapture(card, player)),
    discard: [],
    captured: [],
  });
  return startRound({
    config: settings,
    round: 0,
    starter: 'nobles',
    turn: { phase: 'swap', active: 'knaves' },
    zones: { nobles: initial('nobles'), knaves: initial('knaves') },
    trash: [],
    rngState: seed,
    standing: null,
    roundEnd: null,
    stealsRemaining: 0,
    result: null,
    history: [],
  });
}

function eligibleCards(
  state: GameState,
  phase: 'steal' | 'trash',
  player: Player,
): Card[] {
  const owner = phase === 'steal' ? opponent(player) : player;
  const zones = state.zones[owner];
  if (owned(zones).length <= state.config.minimumDeckSize) return [];
  const source =
    phase === 'steal' ? zones.hand : [...zones.hand, ...zones.discard];
  return source.filter((card) => !isCapture(card, owner));
}

function resolvePenalty(state: GameState, winner: Player): GameState {
  if (state.stealsRemaining > 0 && eligibleCards(state, 'steal', winner).length)
    return { ...state, turn: { phase: 'steal', active: winner } };
  const loser = opponent(winner);
  return {
    ...state,
    stealsRemaining: 0,
    turn: { phase: 'trash', active: loser },
  };
}

function loseRound(
  state: GameState,
  loser: Player,
  reason: RoundEnd['reason'],
): GameState {
  const winner = opponent(loser);
  const end = { winner, loser, reason, revealed: state.zones[loser].hand };
  return resolvePenalty(
    {
      ...state,
      roundEnd: end,
      stealsRemaining: reason === 'fold' ? 1 : 2,
      history: [...state.history, { type: 'round-end', end }],
    },
    winner,
  );
}

function swap(
  state: GameState,
  player: Player,
  ids: readonly CardId[],
): GameState {
  const zones = state.zones[player];
  const selected = new Set(ids);
  const discarded = zones.hand.filter((card) => selected.has(card.id));
  if (
    selected.size !== ids.length ||
    discarded.length !== ids.length ||
    ids.length > zones.draw.length
  )
    throw new RangeError('Invalid swap selection');
  const updated: GameState = {
    ...state,
    turn: { phase: 'show', active: player },
    zones: {
      ...state.zones,
      [player]: {
        ...zones,
        hand: [
          ...zones.hand.filter((card) => !selected.has(card.id)),
          ...zones.draw.slice(0, ids.length),
        ],
        draw: zones.draw.slice(ids.length),
        discard: [...zones.discard, ...discarded],
      },
    },
    history: [...state.history, { type: 'swap', player, count: ids.length }],
  };
  const captures = updated.zones[player].hand.filter((card) =>
    isCapture(card, player),
  );
  if (captures.length < captureTarget) {
    const standing = state.standing?.hand;
    return standing &&
      compareShowdownHands(
        selectBestHand(updated.zones[player].hand),
        standing,
      ) <= 0
      ? loseRound(updated, player, 'failed-challenge')
      : updated;
  }
  const cards = captures.slice(0, captureTarget);
  return {
    ...updated,
    turn: { phase: 'finished', active: null },
    result: { winner: player, cards },
    history: [...updated.history, { type: 'capture-win', player, cards }],
  };
}

function show(
  state: GameState,
  player: Player,
  ids: readonly CardId[],
): GameState {
  const cards = state.zones[player].hand.filter((card) =>
    ids.includes(card.id),
  );
  if (ids.length !== 5 || cards.length !== 5)
    throw new RangeError('Choose five distinct cards from your hand');
  const shown = { player, cards, hand: evaluateHand(cards) };
  const beats =
    !state.standing ||
    compareShowdownHands(shown.hand, state.standing.hand) > 0;
  const updated = {
    ...state,
    history: [
      ...state.history,
      {
        type: 'show',
        shown,
        takesLead: beats && state.standing !== null,
      } as const,
    ],
  };
  if (!beats) return loseRound(updated, player, 'failed-challenge');
  return {
    ...updated,
    standing: shown,
    turn: { phase: 'challenge', active: opponent(player) },
  };
}

export function applyAction(state: GameState, action: GameAction): GameState {
  const { player, type } = action;
  const expected = type === 'play' || type === 'fold' ? 'challenge' : type;
  if (state.turn.phase !== expected || state.turn.active !== player)
    throw new RangeError('Action does not match the active turn');
  if (type === 'play')
    return { ...state, turn: { phase: 'swap', active: player } };
  if (type === 'fold') return loseRound(state, player, 'fold');
  if (type === 'swap') return swap(state, player, action.cards);
  if (type === 'show') return show(state, player, action.cards);
  if (!('card' in action)) throw new RangeError('Invalid action');
  if (type === 'trash' && action.card === null) return startRound(state);

  const card = eligibleCards(state, type, player).find(
    (candidate) => candidate.id === action.card,
  );
  if (!card) throw new RangeError('Invalid deck modification');
  const owner = type === 'steal' ? opponent(player) : player;
  const source = state.zones[owner];
  const zones = {
    ...state.zones,
    [owner]: {
      ...source,
      hand: source.hand.filter((item) => item.id !== card.id),
      discard: source.discard.filter((item) => item.id !== card.id),
    },
  };
  if (type === 'steal')
    zones[player] = {
      ...zones[player],
      captured: [...zones[player].captured, card],
    };
  const updated = {
    ...state,
    zones,
    trash: type === 'trash' ? [...state.trash, card] : state.trash,
    history: [...state.history, { type, player, card }],
  };
  return type === 'steal'
    ? resolvePenalty(
        { ...updated, stealsRemaining: state.stealsRemaining - 1 },
        player,
      )
    : startRound(updated);
}

export function legalActions(state: GameState): GameAction[] {
  const { phase, active: player } = state.turn;
  switch (phase) {
    case 'finished':
      return [];
    case 'challenge':
      return [
        { type: 'play', player },
        { type: 'fold', player },
      ];
    case 'steal':
      return eligibleCards(state, phase, player).map((card) => ({
        type: phase,
        player,
        card: card.id,
      }));
    case 'trash':
      return [
        { type: phase, player, card: null },
        ...eligibleCards(state, phase, player).map((card) => ({
          type: phase,
          player,
          card: card.id,
        })),
      ];
    case 'show':
      return fiveCardHands(state.zones[player].hand).map((hand) => ({
        type: phase,
        player,
        cards: hand.selectedIds,
      }));
    case 'swap': {
      const { hand, draw } = state.zones[player];
      return Array.from({ length: 2 ** hand.length }, (_, mask) =>
        hand.filter((_, index) => mask & (1 << index)).map((card) => card.id),
      )
        .filter((cards) => cards.length <= draw.length)
        .map((cards) => ({ type: phase, player, cards }));
    }
  }
}

export function getPlayerView(state: GameState, player: Player) {
  const publicZones = (owner: Player) => {
    const zones = state.zones[owner];
    const cards = owned(zones);
    return {
      deckSize: cards.length,
      ownedCards: cards.sort((a, b) => a.id.localeCompare(b.id)),
      drawCount: zones.draw.length,
      discard: zones.discard,
      captures: cards.filter((card) => isCapture(card, owner)).length,
    };
  };
  return {
    player,
    round: state.round,
    starter: state.starter,
    turn: state.turn,
    hand: state.zones[player].hand,
    trash: state.trash,
    players: { nobles: publicZones('nobles'), knaves: publicZones('knaves') },
    standing: state.standing,
    roundEnd: state.roundEnd,
    stealsRemaining: state.stealsRemaining,
    result: state.result,
    history: state.history,
    actions: state.turn.active === player ? legalActions(state) : [],
  };
}
