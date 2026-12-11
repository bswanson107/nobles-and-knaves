import { describe, expect, it } from 'vitest';
import {
  applyAction,
  cardColor,
  createGame,
  createStandardDeck,
  getPlayerView,
  legalActions,
  shuffle,
} from '../src/index.js';
import type { CardId, GameState, Player } from '../src/index.js';

const deck = createStandardDeck();
const flush: CardId[] = [
  'hearts-10',
  'hearts-11',
  'hearts-12',
  'hearts-13',
  'hearts-14',
  'diamonds-2',
  'diamonds-3',
];
const pair: CardId[] = [
  'clubs-2',
  'clubs-4',
  'clubs-6',
  'clubs-8',
  'spades-2',
  'spades-10',
  'spades-12',
];

function fixture(nobles: CardId[], knaves: CardId[]): GameState {
  const remaining = deck.filter(
    (card) => !nobles.includes(card.id) && !knaves.includes(card.id),
  );
  const zones = (ids: CardId[], color: 'red' | 'black') => ({
    hand: ids.map((id) => deck.find((card) => card.id === id)!),
    draw: remaining.filter((card) => cardColor(card) === color),
    discard: [],
    captured: [],
  });
  return {
    ...createGame({}, 1),
    zones: { nobles: zones(nobles, 'red'), knaves: zones(knaves, 'black') },
  };
}

function passDiscards(state: GameState): GameState {
  while (state.turn.phase === 'discard') {
    const next = applyAction(state, {
      type: 'discard',
      player: state.turn.active,
      cards: [],
    });
    if (next.round !== state.round) return next;
    state = next;
  }
  return state;
}

function expectConservation(state: GameState) {
  const all = [
    ...Object.values(state.zones).flatMap((zones) => [
      ...zones.hand,
      ...zones.draw,
      ...zones.discard,
      ...zones.captured,
    ]),
    ...state.trash,
  ];
  expect(all.map((card) => card.id).sort()).toEqual(
    deck.map((card) => card.id).sort(),
  );
}

describe('round engine', () => {
  it('deals by faction, starts with the black faction, and replaces public discards from the draw pile', () => {
    const state = createGame({}, 42);
    expect(state.starter).toBe('knaves');
    for (const [player, color] of [
      ['knaves', 'black'],
      ['nobles', 'red'],
    ] as const) {
      expect(state.zones[player].hand).toHaveLength(7);
      expect(state.zones[player].draw).toHaveLength(19);
      expect(
        state.zones[player].hand.every((card) => cardColor(card) === color),
      ).toBe(true);
    }
    const [discard] = state.zones.knaves.hand;
    const next = applyAction(state, {
      type: 'discard',
      player: 'knaves',
      cards: [discard!.id],
    });
    expect(next.zones.knaves.discard).toEqual([discard]);
    expect(next.zones.knaves.hand.at(-1)).toEqual(state.zones.knaves.draw[0]);
    expect(next.turn.active).toBe('nobles');
    expect(next.rngState).toBe(state.rngState);
    expect(state.zones.knaves.discard).toEqual([]);
    expectConservation(next);
  });

  it('rejects wrong actors, duplicates, foreign cards, discards above capacity and invalid config', () => {
    const state = fixture(flush, pair);
    const [first, second] = state.zones.knaves.hand;
    const snapshot = JSON.stringify(state);
    for (const action of [
      { type: 'discard', player: 'nobles', cards: [] },
      { type: 'discard', player: 'knaves', cards: [first!.id, first!.id] },
      { type: 'discard', player: 'knaves', cards: [flush[0]!] },
      { type: 'steal', player: 'knaves', card: null },
    ] as const)
      expect(() => applyAction(state, action)).toThrow(RangeError);
    expect(JSON.stringify(state)).toBe(snapshot);

    const knaves = state.zones.knaves;
    const limited = {
      ...state,
      zones: {
        ...state.zones,
        knaves: {
          ...knaves,
          draw: knaves.draw.slice(0, 1),
          discard: knaves.draw.slice(1),
        },
      },
    };
    expect(legalActions(limited)).toHaveLength(8);
    expect(() =>
      applyAction(limited, {
        type: 'discard',
        player: 'knaves',
        cards: [first!.id, second!.id],
      }),
    ).toThrow(RangeError);
    expect(() => createGame({ minimumDeckSize: 27 }, 1)).toThrow(RangeError);
    expect(() => createGame({ targetVp: 0 }, 1)).toThrow(RangeError);
    expect(() => createGame({ discardTurns: 1.5 }, 1)).toThrow(RangeError);
  });

  it('reveals after four discard turns, steals an unused card, then trashes a public discard', () => {
    const started = fixture(flush, pair);
    const discarded = started.zones.knaves.hand.at(-1)!;
    const initial = applyAction(started, {
      type: 'discard',
      player: 'knaves',
      cards: [discarded.id],
    });
    const showdown = passDiscards(initial);
    expect(
      showdown.history
        .filter((event) => event.type === 'discard')
        .map((event) => event.player),
    ).toEqual(['knaves', 'nobles', 'knaves', 'nobles']);
    expect(showdown.turn).toEqual({ phase: 'steal', active: 'nobles' });
    expect(showdown.showdown?.revealed.knaves).toHaveLength(7);
    const unused = showdown.showdown!.revealed.knaves.find(
      (card) =>
        !showdown.showdown!.selected.knaves.selectedIds.includes(card.id),
    )!;
    const stolen = applyAction(showdown, {
      type: 'steal',
      player: 'nobles',
      card: unused.id,
    });
    expect(stolen.zones.nobles.captured).toEqual([unused]);
    expect(stolen.turn).toEqual({ phase: 'trash', active: 'knaves' });
    expect(() =>
      applyAction(stolen, {
        type: 'trash',
        player: 'knaves',
        card: stolen.zones.knaves.draw[0]!.id,
      }),
    ).toThrow(RangeError);
    expect(() =>
      applyAction(stolen, { type: 'trash', player: 'knaves', card: unused.id }),
    ).toThrow(RangeError);
    const noblesBefore = stolen.zones.nobles;
    const expected = shuffle(
      [
        ...noblesBefore.hand,
        ...noblesBefore.draw,
        ...noblesBefore.discard,
        ...noblesBefore.captured,
      ],
      stolen.rngState,
    );
    const next = applyAction(stolen, {
      type: 'trash',
      player: 'knaves',
      card: discarded.id,
    });
    expect(next.trash).toEqual([discarded]);
    expect(next.round).toBe(2);
    expect(next.starter).toBe('nobles');
    expect([...next.zones.nobles.hand, ...next.zones.nobles.draw]).toEqual(
      expected.items,
    );
    expect(next.zones.knaves.discard).toEqual([]);
    expect(next.zones.nobles.captured).toEqual([]);
    expectConservation(next);
  });

  it('skips trash at the deck minimum after stealing and permits it after passing', () => {
    const initial = fixture(flush, pair);
    const { nobles, knaves } = initial.zones;
    const state = {
      ...initial,
      zones: {
        nobles: { ...nobles, draw: [...nobles.draw, ...knaves.draw.slice(1)] },
        knaves: { ...knaves, draw: knaves.draw.slice(0, 1) },
      },
    };
    const showdown = passDiscards(state);
    const next = applyAction(showdown, {
      type: 'steal',
      player: 'nobles',
      card: pair[0]!,
    });
    expect(next.round).toBe(2);
    expect(next.zones.knaves.draw).toHaveLength(0);
    expectConservation(next);
    const passed = applyAction(showdown, {
      type: 'steal',
      player: 'nobles',
      card: null,
    });
    expect(passed.turn.phase).toBe('trash');
    const bothPassed = applyAction(passed, {
      type: 'trash',
      player: 'knaves',
      card: null,
    });
    expect(bothPassed.round).toBe(2);
    expect(bothPassed.trash).toEqual([]);
  });

  it('scores both players and uses showdown strength for simultaneous victory', () => {
    const state = fixture(
      [
        'clubs-2',
        'diamonds-2',
        'hearts-2',
        'spades-2',
        'diamonds-5',
        'diamonds-7',
        'diamonds-9',
      ],
      [
        'clubs-4',
        'diamonds-4',
        'hearts-4',
        'clubs-6',
        'spades-6',
        'clubs-8',
        'clubs-10',
      ],
    );
    const finished = passDiscards({
      ...state,
      scores: { nobles: 1, knaves: 1 },
    });
    expect(finished.scores).toEqual({ nobles: 4, knaves: 3 });
    expect(finished.result).toEqual({ winner: 'knaves' });
    expect(finished.round).toBe(1);
    expect(legalActions(finished)).toEqual([]);
    expect(() =>
      applyAction(finished, { type: 'steal', player: 'knaves', card: null }),
    ).toThrow(RangeError);
    expectConservation(finished);
    expect(passDiscards(state).result).toEqual({ winner: 'nobles' });
  });

  it('skips modifications on exact ties and scores both hands on other showdowns', () => {
    const state = fixture(
      [
        'clubs-2',
        'hearts-2',
        'spades-2',
        'diamonds-4',
        'hearts-4',
        'hearts-6',
        'hearts-8',
      ],
      [
        'clubs-3',
        'hearts-3',
        'spades-3',
        'clubs-4',
        'spades-4',
        'clubs-6',
        'clubs-8',
      ],
    );
    // With a single deck, matching trip or quad ranks are impossible. Use
    // identical non-scoring hands to exercise an exact tie and skip actions.
    const tied = fixture(flush, [
      'clubs-10',
      'clubs-11',
      'clubs-12',
      'clubs-13',
      'clubs-14',
      'spades-2',
      'spades-3',
    ]);
    const next = passDiscards(tied);
    expect(next.showdown?.winner).toBeNull();
    expect(next.round).toBe(2);
    expect(next.scores).toEqual({ nobles: 0, knaves: 0 });
    expect(passDiscards(state).scores).toEqual({ nobles: 2, knaves: 2 });
  });

  it('redacts hidden hands, draw order, and game randomness from views', () => {
    const state = createGame({}, 57);
    for (const player of ['nobles', 'knaves'] satisfies Player[]) {
      const view = getPlayerView(state, player);
      const other = player === 'nobles' ? 'knaves' : 'nobles';
      expect(view.hand).toEqual(state.zones[player].hand);
      expect(view).not.toHaveProperty('rngState');
      expect(view.players[other]).not.toHaveProperty('draw');
      for (const card of [
        ...state.zones[other].hand,
        ...state.zones[other].draw,
        ...state.zones[player].draw,
      ]) {
        expect(JSON.stringify(view)).not.toContain(card.id);
      }
    }
  });

  it('replays legal action sequences and conserves cards across seeds', () => {
    for (const seed of [1, 5, 91]) {
      const initial = createGame({}, seed);
      let state = initial;
      let rng = seed;
      const actions = [];
      for (let i = 0; i < 200 && state.result === null; i++) {
        const ordered = shuffle(legalActions(state), rng);
        rng = ordered.state;
        const action = ordered.items[0]!;
        actions.push(action);
        state = applyAction(state, action);
        expectConservation(state);
      }
      expect(actions.reduce(applyAction, initial)).toEqual(state);
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    }
  });
});
