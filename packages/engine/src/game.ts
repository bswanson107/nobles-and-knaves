import { cardColor, createStandardDeck } from './cards.js';
import type { Card, CardId } from './cards.js';
import { compareShowdownHands, selectMandatoryHand } from './hands.js';
import type { EvaluatedHand } from './hands.js';
import { shuffle } from './shuffle.js';

export const players = ['nobles', 'knaves'] as const;
export type Player = (typeof players)[number];
type ByPlayer<T> = Readonly<Record<Player, T>>;

const handSize = 7;

export interface GameConfig {
  readonly targetVp: number;
  readonly discardTurns: number;
  readonly minimumDeckSize: number;
}

export const defaultGameConfig: GameConfig = Object.freeze({
  targetVp: 3,
  discardTurns: 2,
  minimumDeckSize: 7,
});

export interface PlayerZones {
  readonly hand: readonly Card[];
  readonly draw: readonly Card[];
  readonly discard: readonly Card[];
  readonly captured: readonly Card[];
}

export type GameAction =
  | {
      readonly type: 'discard';
      readonly player: Player;
      readonly cards: readonly CardId[];
    }
  | {
      readonly type: 'steal' | 'trash';
      readonly player: Player;
      readonly card: CardId | null;
    };

export interface Showdown {
  readonly round: number;
  readonly revealed: ByPlayer<readonly Card[]>;
  readonly selected: ByPlayer<EvaluatedHand>;
  readonly winner: Player | null;
}

export type GameResult = { readonly winner: Player | null };

export type PublicEvent =
  | { readonly type: 'round'; readonly round: number; readonly starter: Player }
  | {
      readonly type: 'discard';
      readonly player: Player;
      readonly cards: readonly Card[];
    }
  | {
      readonly type: 'steal' | 'trash';
      readonly player: Player;
      readonly card: Card | null;
    }
  | {
      readonly type: 'showdown';
      readonly showdown: Showdown;
      readonly scores: ByPlayer<number>;
    }
  | { readonly type: 'result'; readonly result: GameResult };

type Turn =
  | {
      readonly phase: 'discard';
      readonly active: Player;
      readonly turnsTaken: number;
    }
  | { readonly phase: 'steal' | 'trash'; readonly active: Player }
  | { readonly phase: 'finished'; readonly active: null };

export interface GameState {
  readonly config: GameConfig;
  readonly round: number;
  readonly starter: Player;
  readonly turn: Turn;
  readonly zones: ByPlayer<PlayerZones>;
  readonly scores: ByPlayer<number>;
  readonly trash: readonly Card[];
  readonly rngState: number;
  readonly showdown: Showdown | null;
  readonly result: GameResult | null;
  readonly history: readonly PublicEvent[];
}

function opponent(player: Player): Player {
  return player === 'nobles' ? 'knaves' : 'nobles';
}

function owned(zones: PlayerZones): Card[] {
  return [...zones.hand, ...zones.draw, ...zones.discard, ...zones.captured];
}

function deckSize(zones: PlayerZones): number {
  return (
    zones.hand.length +
    zones.draw.length +
    zones.discard.length +
    zones.captured.length
  );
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
    turn: { phase: 'discard', active: starter, turnsTaken: 0 },
    zones: { nobles: deal(nobles.items), knaves: deal(knaves.items) },
    rngState: knaves.state,
    history: [...state.history, { type: 'round', round, starter }],
  };
}

export function createGame(
  config: Partial<GameConfig>,
  seed: number,
): GameState {
  const settings = { ...defaultGameConfig, ...config };
  if (
    !Number.isSafeInteger(settings.targetVp) ||
    settings.targetVp < 1 ||
    !Number.isSafeInteger(settings.discardTurns) ||
    settings.discardTurns < 1 ||
    settings.discardTurns > Math.floor(Number.MAX_SAFE_INTEGER / 2) ||
    !Number.isInteger(settings.minimumDeckSize) ||
    settings.minimumDeckSize < handSize ||
    settings.minimumDeckSize > 26
  ) {
    throw new RangeError('Invalid game configuration');
  }

  const deck = createStandardDeck();
  const initialZones = (color: 'red' | 'black'): PlayerZones => ({
    hand: [],
    draw: deck.filter((card) => cardColor(card) === color),
    discard: [],
    captured: [],
  });
  return startRound({
    config: settings,
    round: 0,
    starter: 'nobles',
    turn: { phase: 'discard', active: 'knaves', turnsTaken: 0 },
    zones: { nobles: initialZones('red'), knaves: initialZones('black') },
    scores: { nobles: 0, knaves: 0 },
    trash: [],
    rngState: seed,
    showdown: null,
    result: null,
    history: [],
  });
}

function modificationCards(
  state: GameState,
  phase: 'steal' | 'trash',
  player: Player,
): readonly Card[] {
  const source = state.zones[phase === 'steal' ? opponent(player) : player];
  if (deckSize(source) <= state.config.minimumDeckSize) return [];
  return phase === 'steal' ? source.hand : [...source.hand, ...source.discard];
}

function nextModification(
  state: GameState,
  phase: 'steal' | 'trash',
  winner: Player,
): GameState {
  if (phase === 'steal' && modificationCards(state, 'steal', winner).length) {
    return { ...state, turn: { phase: 'steal', active: winner } };
  }
  const loser = opponent(winner);
  if (modificationCards(state, 'trash', loser).length) {
    return { ...state, turn: { phase: 'trash', active: loser } };
  }
  return startRound(state);
}

function resolveShowdown(state: GameState): GameState {
  const revealed = {
    nobles: state.zones.nobles.hand,
    knaves: state.zones.knaves.hand,
  };
  const selected = {
    nobles: selectMandatoryHand(revealed.nobles),
    knaves: selectMandatoryHand(revealed.knaves),
  };
  const comparison = compareShowdownHands(selected.nobles, selected.knaves);
  const winner = comparison === 0 ? null : comparison > 0 ? 'nobles' : 'knaves';
  const showdown: Showdown = { round: state.round, revealed, selected, winner };
  const scores = {
    nobles: state.scores.nobles + selected.nobles.vp,
    knaves: state.scores.knaves + selected.knaves.vp,
  };
  const scored = {
    ...state,
    showdown,
    scores,
    history: [
      ...state.history,
      { type: 'showdown', showdown, scores } satisfies PublicEvent,
    ],
  };
  const noblesReachedTarget = scores.nobles >= state.config.targetVp;
  const knavesReachedTarget = scores.knaves >= state.config.targetVp;
  if (noblesReachedTarget || knavesReachedTarget) {
    const result: GameResult = {
      winner:
        noblesReachedTarget && knavesReachedTarget
          ? winner
          : noblesReachedTarget
            ? 'nobles'
            : 'knaves',
    };
    return {
      ...scored,
      result,
      turn: { phase: 'finished', active: null },
      history: [...scored.history, { type: 'result', result }],
    };
  }
  return winner === null
    ? startRound(scored)
    : nextModification(scored, 'steal', winner);
}

function discardLimit(zones: PlayerZones): number {
  return Math.min(zones.hand.length, zones.draw.length);
}

function applyDiscard(
  state: GameState,
  action: Extract<GameAction, { type: 'discard' }>,
  turnsTaken: number,
): GameState {
  const zones = state.zones[action.player];
  const ids = new Set(action.cards);
  const discarded = zones.hand.filter((card) => ids.has(card.id));
  if (
    ids.size !== action.cards.length ||
    discarded.length !== ids.size ||
    ids.size > discardLimit(zones)
  ) {
    throw new RangeError('Invalid discard selection');
  }
  const updated = {
    ...state,
    zones: {
      ...state.zones,
      [action.player]: {
        ...zones,
        hand: [
          ...zones.hand.filter((card) => !ids.has(card.id)),
          ...zones.draw.slice(0, ids.size),
        ],
        draw: zones.draw.slice(ids.size),
        discard: [...zones.discard, ...discarded],
      },
    },
    history: [
      ...state.history,
      {
        type: 'discard',
        player: action.player,
        cards: discarded,
      } satisfies PublicEvent,
    ],
  };
  const completed = turnsTaken + 1;
  return completed === state.config.discardTurns * 2
    ? resolveShowdown(updated)
    : {
        ...updated,
        turn: {
          phase: 'discard',
          active: opponent(action.player),
          turnsTaken: completed,
        },
      };
}

export function applyAction(state: GameState, action: GameAction): GameState {
  const turn = state.turn;
  if (
    turn.phase === 'finished' ||
    action.type !== turn.phase ||
    action.player !== turn.active
  ) {
    throw new RangeError('Action does not match the active turn');
  }
  if (action.type === 'discard' && turn.phase === 'discard') {
    return applyDiscard(state, action, turn.turnsTaken);
  }
  if (action.type === 'discard') throw new RangeError('Invalid discard phase');

  const { player, type, card: id } = action;
  const card = modificationCards(state, type, player).find(
    (candidate) => candidate.id === id,
  );
  if (id !== null && !card) throw new RangeError('Invalid deck modification');
  const source = type === 'steal' ? opponent(player) : player;
  const sourceZones = state.zones[source];
  const zones = { ...state.zones };
  if (card) {
    zones[source] = {
      ...sourceZones,
      hand: sourceZones.hand.filter((candidate) => candidate.id !== id),
      discard: sourceZones.discard.filter((candidate) => candidate.id !== id),
    };
    if (type === 'steal') {
      zones[player] = {
        ...zones[player],
        captured: [...zones[player].captured, card],
      };
    }
  }
  const updated = {
    ...state,
    zones,
    trash: type === 'trash' && card ? [...state.trash, card] : state.trash,
    history: [
      ...state.history,
      { type, player, card: card ?? null } satisfies PublicEvent,
    ],
  };
  return type === 'steal'
    ? nextModification(updated, 'trash', player)
    : startRound(updated);
}

export function legalActions(state: GameState): GameAction[] {
  const { phase, active: player } = state.turn;
  if (phase === 'finished') return [];
  if (phase !== 'discard') {
    return [
      { type: phase, player, card: null },
      ...modificationCards(state, phase, player).map((card) => ({
        type: phase,
        player,
        card: card.id,
      })),
    ];
  }
  const zones = state.zones[player];
  const limit = discardLimit(zones);
  const actions: GameAction[] = [];
  for (let mask = 0; mask < 2 ** zones.hand.length; mask++) {
    const cards = zones.hand
      .filter((_, index) => (mask & (1 << index)) !== 0)
      .map((card) => card.id);
    if (cards.length <= limit) actions.push({ type: 'discard', player, cards });
  }
  return actions;
}

/** Only public information and this player's current hand and legal actions. */
export function getPlayerView(state: GameState, player: Player) {
  const publicZones = (zones: PlayerZones) => ({
    deckSize: deckSize(zones),
    drawCount: zones.draw.length,
    discard: zones.discard,
    captured: zones.captured,
  });
  return {
    player,
    config: state.config,
    round: state.round,
    starter: state.starter,
    turn: state.turn,
    scores: state.scores,
    hand: state.zones[player].hand,
    players: {
      nobles: publicZones(state.zones.nobles),
      knaves: publicZones(state.zones.knaves),
    },
    trash: state.trash,
    showdown: state.showdown,
    result: state.result,
    history: state.history,
    actions: state.turn.active === player ? legalActions(state) : [],
  };
}
