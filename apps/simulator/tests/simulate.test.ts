import { describe, expect, it } from 'vitest';
import { strategies } from '@nobles-and-knaves/bots';
import { createGame, getPlayerView } from '@nobles-and-knaves/engine';
import { resultsCsv, simulate } from '../src/simulate.js';
import type { SimulationOptions } from '../src/simulate.js';

const defaults = {
  games: 4,
  seed: 21,
  roundCap: 40,
  matchup: { nobles: 'heuristic-v1', knaves: 'random-v1' },
  paired: true,
  config: {},
} satisfies SimulationOptions;

describe('baseline bots', () => {
  it('selects reproducible legal actions using only a player view', () => {
    const game = createGame({}, 123);
    const view = getPlayerView(game, 'knaves');
    for (const bot of Object.values(strategies)) {
      const result = bot(view, 42);
      expect(result).toEqual(bot(view, 42));
      expect(view.actions).toContain(result.action);
      expect(() => bot(getPlayerView(game, 'nobles'), 42)).toThrow(RangeError);
    }
  });
});

describe('simulator', () => {
  it('replays the same matchups and pairs deal seeds across swapped factions', () => {
    const report = simulate(defaults);
    expect(report).toEqual(simulate(defaults));
    expect(report.results.map(({ seed, swapped }) => [seed, swapped])).toEqual([
      [21, false],
      [21, true],
      [22, false],
      [22, true],
    ]);
    expect(report.results[1]?.matchup).toEqual({
      nobles: 'random-v1',
      knaves: 'heuristic-v1',
    });
    expect(Object.values(report.outcomes).reduce((a, b) => a + b)).toBe(4);
    expect(resultsCsv(report.results).trim().split('\n')).toHaveLength(5);
  });

  it('distinguishes capping after a full round from terminal draws', () => {
    const report = simulate({
      ...defaults,
      roundCap: 1,
      config: { targetVp: 100 },
    });
    expect(report.outcomes).toEqual({
      nobles: 0,
      knaves: 0,
      draw: 0,
      'round-cap': 4,
    });
    expect(report.results.every(({ rounds }) => rounds === 1)).toBe(true);
  });

  it('validates paired counts and rejects invalid seeds and caps', () => {
    for (const override of [{ games: 3 }, { seed: 0 }, { roundCap: 0 }]) {
      expect(() => simulate({ ...defaults, ...override })).toThrow(RangeError);
    }
  });
});
