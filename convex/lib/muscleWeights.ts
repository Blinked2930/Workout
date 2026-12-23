// Single source of truth for how many sets each muscle earns from a lift.
// Used by the Volume page, the weekly summary, the AI coach and the exercise editor.

export type MuscleWeights = Record<string, number>;

export const MUSCLE_KEYS = [
  "chest", "shoulders", "triceps", "back", "upperTraps", "biceps",
  "glutes", "quads", "hamstrings", "calves", "forearms", "neck", "core",
] as const;

// Push/Pull movements where the elbow doesn't work through a range, so arms earn nothing.
const NO_ARM_WORK =
  /\b(fly|flys|flyes?|flies|raises?|cross\s?-?overs?|pec deck|shrugs?|pull\s?-?overs?|face pulls?|back extensions?|dead hangs?)\b/i;

/** Triceps credit for Push work and biceps credit for Pull work that isn't direct arm training. */
export function getIndirectArmWeights(ex: {
  name?: string;
  category?: string;
  subcategory?: string;
}): { triceps?: number; biceps?: number } {
  const sub = (ex.subcategory ?? "").toLowerCase();
  if (NO_ARM_WORK.test(ex.name ?? "")) return {};
  if (ex.category === "Push" && sub !== "triceps") {
    return { triceps: sub === "chest" || sub === "shoulders" ? 0.5 : 0.25 };
  }
  if (ex.category === "Pull" && sub === "back") return { biceps: 0.5 };
  if (ex.category === "Pull" && sub === "upper traps") return { biceps: 0.25 };
  return {};
}

/** Stored weights, plus indirect arm credit where none was ever set. An explicit 0 is respected. */
export function getEffectiveMuscleWeights(ex: {
  name?: string;
  category?: string;
  subcategory?: string;
  muscleWeights?: Record<string, number | undefined>;
}): MuscleWeights {
  const weights: MuscleWeights = { ...getIndirectArmWeights(ex) };
  for (const [key, value] of Object.entries(ex.muscleWeights ?? {})) {
    if (value !== undefined) weights[key] = value;
  }
  return weights;
}

export function getDefaultMuscleWeights(
  category: string,
  subcategory: string,
  name = "",
): MuscleWeights {
  const weights: MuscleWeights = Object.fromEntries(MUSCLE_KEYS.map((k) => [k, 0]));
  const sub = subcategory.toLowerCase();

  if (category === "Push") {
    if (sub === "chest") { weights.chest = 1; weights.shoulders = 0.5; }
    else if (sub === "shoulders") weights.shoulders = 1;
    else if (sub === "triceps") weights.triceps = 1;
  } else if (category === "Pull") {
    if (sub === "back") weights.back = 1;
    else if (sub === "upper traps") { weights.upperTraps = 1; weights.back = 0.5; }
    else if (sub === "biceps") weights.biceps = 1;
  } else if (category === "Legs") {
    if (sub === "quads") weights.quads = 1;
    else if (sub === "hamstrings") { weights.hamstrings = 1; weights.glutes = 0.5; }
    else if (sub === "glutes") { weights.glutes = 1; weights.hamstrings = 0.5; }
    else if (sub === "calves") weights.calves = 1;
  } else if (category === "Extra") {
    if (sub === "forearms") weights.forearms = 1;
    else if (sub === "neck") weights.neck = 1;
    else if (sub === "core") weights.core = 1;
  }

  return { ...weights, ...getIndirectArmWeights({ name, category, subcategory }) };
}

/** Weekly sets per muscle. Lifts whose exercise was renamed or archived use their category defaults. */
export function countSetsPerMuscle(
  lifts: { exerciseName: string; category: string; subcategory?: string; sets: number }[],
  exercises: Parameters<typeof getEffectiveMuscleWeights>[0][],
): Record<string, number> {
  const byName = new Map(
    exercises.map((ex) => [(ex.name ?? "").toLowerCase(), getEffectiveMuscleWeights(ex)]),
  );
  const totals: Record<string, number> = {};
  for (const lift of lifts) {
    const weights =
      byName.get(lift.exerciseName.toLowerCase()) ??
      getDefaultMuscleWeights(lift.category, lift.subcategory ?? "", lift.exerciseName);
    for (const [muscle, weight] of Object.entries(weights)) {
      if (weight > 0) totals[muscle] = (totals[muscle] ?? 0) + lift.sets * weight;
    }
  }
  return totals;
}

const LEGACY_GOAL_KEYS: Record<string, string> = {
  "triceps - isolation": "triceps",
  "biceps - isolation": "biceps",
  "upper traps": "upperTraps",
  glute: "glutes",
};

/** Older seeds stored goals under display labels ("Glute", "Biceps - Isolation"). */
export function normalizeGoalKey(muscleGroup: string): string {
  const lower = muscleGroup.toLowerCase();
  return LEGACY_GOAL_KEYS[lower] ?? MUSCLE_KEYS.find((k) => k.toLowerCase() === lower) ?? muscleGroup;
}
