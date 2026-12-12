import { strategies } from '@pirate-poker/bots';
import type { Strategy } from '@pirate-poker/bots';
import { applyAction, createGame, getPlayerView } from '@pirate-poker/engine';
import type { GameConfig, Player } from '@pirate-poker/engine';

export interface SimulationOptions {
  readonly games: number;
  readonly seed: number;
  readonly roundCap: number;
  readonly matchup: Readonly<Record<Player, Strategy>>;
  readonly paired: boolean;
  readonly config: Partial<GameConfig>;
}

const maxSeed = 0xffff_ffff;

function validateInteger(
  value: number,
  name: string,
  max = Number.MAX_SAFE_INTEGER,
) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new RangeError(`${name} must be an integer from 1 to ${max}`);
  }
}

function seedAt(base: number, offset: number): number {
  return ((base - 1 + offset) % maxSeed) + 1;
}

// Fixed constants mix the deal seed into reproducible, separate bot streams.
function botSeed(seed: number, salt: number): number {
  let value = (seed ^ salt) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0 || salt;
}

function playGame(options: SimulationOptions, index: number) {
  const pairIndex = options.paired ? Math.floor(index / 2) : index;
  const swapped = options.paired && index % 2 === 1;
  const seed = seedAt(options.seed, pairIndex);
  const matchup = swapped
    ? { nobles: options.matchup.knaves, knaves: options.matchup.nobles }
    : options.matchup;
  const seeds = {
    nobles: botSeed(seed, swapped ? 0x9e3779b9 : 0x243f6a88),
    knaves: botSeed(seed, swapped ? 0x243f6a88 : 0x9e3779b9),
  };
  let state = createGame(options.config, seed);
  while (state.turn.active !== null && state.round <= options.roundCap) {
    const player = state.turn.active;
    const bot = strategies[matchup[player]];
    const decision = bot(getPlayerView(state, player), seeds[player]);
    seeds[player] = decision.seed;
    state = applyAction(state, decision.action);
  }
  const view = getPlayerView(state, 'nobles');
  const ends = state.history.filter((event) => event.type === 'round-end');
  const firstFive = { nobles: 0, knaves: 0 };
  const captureCounts = { nobles: 0, knaves: 0 };
  let round = 0;
  let leadChanges = 0;
  let firstResponseFolds = 0;
  let exchangedLead = false;
  for (const event of state.history) {
    if (event.type === 'round') {
      round = event.round;
      exchangedLead = false;
    }
    if (event.type === 'show' && event.takesLead) {
      leadChanges++;
      exchangedLead = true;
    }
    if (
      event.type === 'round-end' &&
      event.end.reason === 'fold' &&
      !exchangedLead
    )
      firstResponseFolds++;
    if (event.type === 'steal' && ++captureCounts[event.player] === 5)
      firstFive[event.player] = round;
  }
  const outcome = state.result?.winner ?? 'round-cap';
  return {
    game: index + 1,
    seed,
    swapped,
    matchup,
    outcome,
    rounds: Math.min(state.round, options.roundCap),
    captures: {
      nobles: view.players.nobles.captures,
      knaves: view.players.knaves.captures,
    },
    folds: ends.filter((event) => event.end.reason === 'fold').length,
    leadChanges,
    firstResponseFolds,
    roundsFromFive: state.result
      ? state.round - firstFive[state.result.winner]
      : null,
  } as const;
}

export function simulate(options: SimulationOptions) {
  validateInteger(options.games, 'Game count', maxSeed);
  validateInteger(options.seed, 'Seed', maxSeed);
  validateInteger(options.roundCap, 'Round cap');
  if (options.paired && options.games % 2 !== 0) {
    throw new RangeError('Paired matchups require an even game count');
  }
  for (const strategy of Object.values(options.matchup)) {
    if (!Object.hasOwn(strategies, strategy))
      throw new RangeError(`Unknown strategy: ${strategy}`);
  }
  const config = createGame(options.config, options.seed).config;
  const results = Array.from({ length: options.games }, (_, index) =>
    playGame(options, index),
  );
  const outcomes = { nobles: 0, knaves: 0, 'round-cap': 0 };
  for (const result of results) outcomes[result.outcome]++;
  return { ...options, config, outcomes, results };
}

export function resultsCsv(
  results: ReturnType<typeof simulate>['results'],
): string {
  const rows = results.map(
    ({
      game,
      seed,
      swapped,
      matchup,
      outcome,
      rounds,
      captures,
      folds,
      leadChanges,
      firstResponseFolds,
      roundsFromFive,
    }) =>
      [
        game,
        seed,
        swapped,
        matchup.nobles,
        matchup.knaves,
        outcome,
        rounds,
        captures.nobles,
        captures.knaves,
        folds,
        leadChanges,
        firstResponseFolds,
        roundsFromFive,
      ].join(','),
  );
  return [
    'game,seed,swapped,nobles_bot,knaves_bot,outcome,rounds,nobles_captures,knaves_captures,folds,lead_changes,first_response_folds,rounds_from_five',
    ...rows,
    '',
  ].join('\n');
}
