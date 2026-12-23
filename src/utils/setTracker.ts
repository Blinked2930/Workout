// Counts sets and the rests between them for one exercise, as the user taps the rest clock.

export interface TrackedSets {
  sets: number;
  /** rests[i] is the seconds rested between set i+1 and set i+2. */
  rests: number[];
}

export const NO_SETS: TrackedSets = { sets: 0, rests: [] };

export function finishSet({ sets, rests }: TrackedSets): TrackedSets {
  return { sets: sets + 1, rests };
}

/** Time before the first set is getting set up, not rest, so it isn't recorded. */
export function finishRest({ sets, rests }: TrackedSets, seconds: number): TrackedSets {
  if (seconds <= 0 || rests.length >= sets) return { sets, rests };
  return { sets, rests: [...rests, seconds] };
}

export function undoSet({ sets, rests }: TrackedSets): TrackedSets {
  const remaining = Math.max(0, sets - 1);
  return { sets: remaining, rests: rests.slice(0, remaining) };
}

/** Average rest between completed sets. A rest after the last set doesn't count. */
export function averageRest({ sets, rests }: TrackedSets): number | undefined {
  const between = rests.slice(0, Math.max(0, sets - 1));
  if (between.length === 0) return undefined;
  return Math.round(between.reduce((sum, s) => sum + s, 0) / between.length);
}
