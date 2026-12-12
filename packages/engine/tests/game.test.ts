import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  createStandardDeck,
  getPlayerView,
  isCapture,
  legalActions,
  selectBestHand,
} from '../src/index.js';
import type { CardId, GameState, Player } from '../src/index.js';

function hand(...ids: CardId[]) {
  return ids.map((id) => createStandardDeck().find((card) => card.id === id)!);
}

const black = [
  'clubs-2',
  'clubs-3',
  'clubs-4',
  'clubs-5',
  'clubs-6',
  'spades-8',
  'spades-13',
] as const;
const red = [
  'hearts-2',
  'hearts-3',
  'hearts-4',
  'hearts-5',
  'hearts-6',
  'diamonds-8',
  'diamonds-14',
] as const;

function fixture() {
  const game = createGame({}, 42);
  const blackHand = hand(...black);
  const redHand = hand(...red);
  return {
    ...game,
    zones: {
      knaves: {
        ...game.zones.knaves,
        hand: blackHand,
        draw: createStandardDeck().filter(
          (card) =>
            !isCapture(card, 'knaves') &&
            !blackHand.some((held) => held.id === card.id),
        ),
      },
      nobles: {
        ...game.zones.nobles,
        hand: redHand,
        draw: createStandardDeck().filter(
          (card) =>
            !isCapture(card, 'nobles') &&
            !redHand.some((held) => held.id === card.id),
        ),
      },
    },
  };
}

function submit(state: GameState, player: Player, cards: readonly CardId[]) {
  return applyAction(applyAction(state, { type: 'swap', player, cards: [] }), {
    type: 'show',
    player,
    cards,
  });
}

describe('showdown ladder', () => {
  it('lets the opener lead weak, the challenger beat it, and the opener reuse cards', () => {
    let state = fixture();
    state = submit(state, 'knaves', [
      'clubs-2',
      'clubs-3',
      'clubs-5',
      'spades-8',
      'spades-13',
    ]);
    expect(state.standing?.hand.category).toBe('high-card');
    expect(getPlayerView(state, 'nobles').standing?.cards).toHaveLength(5);
    const view = getPlayerView(state, 'nobles');
    expect(view.hand.some((card) => card.id === 'clubs-4')).toBe(false);
    expect(view.standing?.cards.some((card) => card.id === 'clubs-4')).toBe(
      false,
    );
    const publicIds = view.players.knaves.ownedCards.map((card) => card.id);
    expect(publicIds).toEqual([...publicIds].sort());
    expect(publicIds).toHaveLength(26);
    state = applyAction(state, { type: 'play', player: 'nobles' });
    state = submit(state, 'nobles', [
      'hearts-2',
      'hearts-3',
      'hearts-5',
      'diamonds-8',
      'diamonds-14',
    ]);
    expect(state.standing?.player).toBe('nobles');
    state = applyAction(state, { type: 'play', player: 'knaves' });
    state = submit(
      state,
      'knaves',
      selectBestHand(state.zones.knaves.hand).selectedIds,
    );
    expect(state.standing?.hand.category).toBe('straight-flush');
    expect(state.turn).toEqual({ phase: 'challenge', active: 'nobles' });
  });

  it.each(['fold', 'failed-challenge'] as const)(
    'resolves %s with the correct steals followed by an optional trash',
    (reason) => {
      let state = fixture();
      state = submit(
        state,
        'knaves',
        selectBestHand(state.zones.knaves.hand).selectedIds,
      );
      state =
        reason === 'fold'
          ? applyAction(state, { type: 'fold', player: 'nobles' })
          : applyAction(
              applyAction(state, { type: 'play', player: 'nobles' }),
              { type: 'swap', player: 'nobles', cards: [] },
            );
      expect(state.roundEnd?.reason).toBe(reason);
      expect(state.roundEnd?.revealed).toHaveLength(7);
      expect(state.stealsRemaining).toBe(reason === 'fold' ? 1 : 2);
      state = applyAction(state, {
        type: 'steal',
        player: 'knaves',
        card: 'diamonds-14',
      });
      if (reason !== 'fold')
        state = applyAction(state, {
          type: 'steal',
          player: 'knaves',
          card: 'hearts-2',
        });
      expect(state.turn.phase).toBe('trash');
      state = applyAction(state, {
        type: 'trash',
        player: 'nobles',
        card: 'hearts-3',
      });
      expect(state.round).toBe(2);
      expect(state.starter).toBe('nobles');
      expect(state.trash.map((card) => card.id)).toEqual(['hearts-3']);
      expect(getPlayerView(state, 'knaves').players.knaves.captures).toBe(
        reason === 'fold' ? 1 : 2,
      );
    },
  );

  it('wins on five captures before choosing five or comparing against a straight flush', () => {
    let state = fixture();
    state = submit(
      state,
      'knaves',
      selectBestHand(state.zones.knaves.hand).selectedIds,
    );
    const captures = hand(
      'spades-2',
      'spades-3',
      'spades-4',
      'spades-5',
      'spades-6',
    );
    state = {
      ...state,
      zones: {
        ...state.zones,
        knaves: {
          ...state.zones.knaves,
          draw: state.zones.knaves.draw.filter(
            (card) => !captures.some((item) => item.id === card.id),
          ),
        },
        nobles: {
          ...state.zones.nobles,
          draw: [...captures, ...state.zones.nobles.draw],
        },
      },
    };
    state = applyAction(state, { type: 'play', player: 'nobles' });
    state = applyAction(state, {
      type: 'swap',
      player: 'nobles',
      cards: red.slice(0, 5),
    });
    expect(state.result).toEqual({ winner: 'nobles', cards: captures });
    expect(legalActions(state)).toEqual([]);
    expect(() =>
      applyAction(state, { type: 'fold', player: 'nobles' }),
    ).toThrow();
  });

  it('forbids recapture and trashing a capture when the challenger folds before showing', () => {
    let state = fixture();
    state = submit(
      state,
      'knaves',
      selectBestHand(state.zones.knaves.hand).selectedIds,
    );
    const capture = hand('spades-2')[0]!;
    state = {
      ...state,
      zones: {
        nobles: {
          ...state.zones.nobles,
          hand: [...state.zones.nobles.hand.slice(1), capture],
        },
        knaves: {
          ...state.zones.knaves,
          draw: state.zones.knaves.draw.filter(
            (card) => card.id !== capture.id,
          ),
        },
      },
    };
    state = applyAction(state, { type: 'fold', player: 'nobles' });
    expect(() =>
      applyAction(state, { type: 'steal', player: 'knaves', card: capture.id }),
    ).toThrow();
    state = applyAction(state, {
      type: 'steal',
      player: 'knaves',
      card: 'hearts-3',
    });
    expect(() =>
      applyAction(state, { type: 'trash', player: 'nobles', card: capture.id }),
    ).toThrow();
  });

  it('enforces the deck floor between steals and before trashing', () => {
    let state = fixture();
    state = {
      ...state,
      config: { minimumDeckSize: 26 },
      zones: {
        ...state.zones,
        nobles: {
          ...state.zones.nobles,
          draw: [...state.zones.nobles.draw, hand('spades-2')[0]!],
        },
        knaves: {
          ...state.zones.knaves,
          draw: state.zones.knaves.draw.filter(
            (card) => card.id !== 'spades-2',
          ),
        },
      },
    };
    state = submit(state, 'knaves', [
      'clubs-2',
      'clubs-3',
      'clubs-4',
      'clubs-5',
      'clubs-6',
    ]);
    state = applyAction(
      applyAction(state, { type: 'play', player: 'nobles' }),
      { type: 'swap', player: 'nobles', cards: [] },
    );
    state = applyAction(state, {
      type: 'steal',
      player: 'knaves',
      card: 'hearts-2',
    });
    expect(legalActions(state)).toEqual([
      { type: 'trash', player: 'nobles', card: null },
    ]);
  });

  it('validates actor, configuration and unique selections without mutating the source', () => {
    const state = fixture();
    const snapshot = JSON.stringify(state);
    expect(() => createGame({ minimumDeckSize: 6 }, 1)).toThrow();
    expect(() =>
      applyAction(state, { type: 'swap', player: 'nobles', cards: [] }),
    ).toThrow();
    expect(() =>
      applyAction(state, {
        type: 'swap',
        player: 'knaves',
        cards: ['clubs-2', 'clubs-2'],
      }),
    ).toThrow();
    expect(() =>
      submit(state, 'knaves', [
        'clubs-2',
        'clubs-2',
        'clubs-3',
        'clubs-4',
        'clubs-5',
      ]),
    ).toThrow();
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('conserves cards and replays deterministic actions across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      let state = createGame({}, seed);
      expect(state.starter).toBe('knaves');
      expect(
        state.zones.knaves.hand.every((card) => !isCapture(card, 'knaves')),
      ).toBe(true);
      let replay = createGame({}, seed);
      for (let step = 0; step < 140 && state.turn.active !== null; step++) {
        const actions = legalActions(state);
        const action = actions[(seed + step * 17) % actions.length]!;
        state = applyAction(state, action);
        replay = applyAction(replay, action);
        const cards = Object.values(state.zones)
          .flatMap((zones) => Object.values(zones).flat())
          .concat(state.trash);
        expect(cards).toHaveLength(52);
        expect(new Set(cards.map((card) => card.id)).size).toBe(52);
      }
      expect(replay).toEqual(state);
    }
  });
});
