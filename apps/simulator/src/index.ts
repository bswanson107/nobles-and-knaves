import { writeFileSync } from 'node:fs';
import { argv, stderr, stdout, exit } from 'node:process';
import { parseArgs } from 'node:util';
import { strategies } from '@pirate-poker/bots';
import type { Strategy } from '@pirate-poker/bots';
import { resultsCsv, simulate } from './simulate.js';

const help = `Usage: pnpm simulate [options]
  --games <count>             Number of games (default 20)
  --seed <integer>            Nonzero unsigned 32-bit seed (default 1)
  --round-cap <count>          Maximum completed rounds per game (default 500)
  --redbeards <strategy>      Redbeards bot (default heuristic-v1)
  --blackbeards <strategy>    Blackbeards bot (default random-v1)
  --paired                    Swap factions on alternating games with the same deal seed
  --target-vp <count>          Experimental VP target
  --discard-turns <count>     Experimental discard opportunities per player
  --minimum-deck-size <count> Experimental minimum owned deck size
  --csv <path>                Write per-game CSV results
  --help                      Show this help

Strategies: ${Object.keys(strategies).join(', ')}
`;

function integer(
  value: string | undefined,
  fallback?: number,
): number | undefined {
  return value === undefined
    ? fallback
    : /^\d+$/.test(value)
      ? Number(value)
      : NaN;
}

function strategy(value: string): Strategy {
  if (!Object.hasOwn(strategies, value))
    throw new RangeError(`Unknown strategy: ${value}`);
  return value as Strategy;
}

try {
  const { values } = parseArgs({
    args: argv.slice(2),
    options: {
      games: { type: 'string', default: '20' },
      seed: { type: 'string', default: '1' },
      'round-cap': { type: 'string', default: '500' },
      redbeards: { type: 'string' },
      blackbeards: { type: 'string' },
      nobles: { type: 'string' },
      knaves: { type: 'string' },
      paired: { type: 'boolean', default: false },
      'target-vp': { type: 'string' },
      'discard-turns': { type: 'string' },
      'minimum-deck-size': { type: 'string' },
      csv: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    stdout.write(help);
  } else {
    const report = simulate({
      games: integer(values.games)!,
      seed: integer(values.seed)!,
      roundCap: integer(values['round-cap'])!,
      matchup: {
        nobles: strategy(values.redbeards ?? values.nobles ?? 'heuristic-v1'),
        knaves: strategy(values.blackbeards ?? values.knaves ?? 'random-v1'),
      },
      paired: values.paired,
      config: {
        ...(values['target-vp'] !== undefined
          ? { targetVp: integer(values['target-vp']) }
          : {}),
        ...(values['discard-turns'] !== undefined
          ? { discardTurns: integer(values['discard-turns']) }
          : {}),
        ...(values['minimum-deck-size'] !== undefined
          ? { minimumDeckSize: integer(values['minimum-deck-size']) }
          : {}),
      },
    });
    if (values.csv !== undefined)
      writeFileSync(values.csv, resultsCsv(report.results), 'utf8');
    stdout.write(JSON.stringify(report, null, 2) + '\n');
  }
} catch (error) {
  stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  exit(1);
}
