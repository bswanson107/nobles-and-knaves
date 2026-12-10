const maxState = 0xffff_ffff;

// Xorshift32 visits every nonzero unsigned 32-bit state.
function nextState(state: number): number {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return state >>> 0;
}

export function shuffle<T>(
  items: readonly T[],
  seed: number,
): { items: T[]; state: number } {
  if (!Number.isInteger(seed) || seed < 1 || seed > maxState) {
    throw new RangeError('Seed must be a nonzero unsigned 32-bit integer');
  }
  const shuffled = [...items];
  let state = seed;
  for (let index = shuffled.length - 1; index > 0; index--) {
    const choices = index + 1;
    const limit = maxState - (maxState % choices);
    do {
      state = nextState(state);
    } while (state - 1 >= limit);
    const other = (state - 1) % choices;
    [shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!];
  }
  return { items: shuffled, state };
}
