// src/utils/exerciseSearch.ts
export interface SearchableExercise {
  name?: string;
  category?: string;
  subcategory?: string;
  isArchived?: boolean;
}

export function scoreExerciseMatch(ex: SearchableExercise, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const name = String(ex?.name || "").trim().toLowerCase();
  const subcat = String(ex?.subcategory || "").trim().toLowerCase();
  const cat = String(ex?.category || "").trim().toLowerCase();

  if (!name) return -1;
  if (name === q) return 1000;
  if (name.startsWith(`${q} `) || name.startsWith(q)) return 700;

  const tokens = name.split(/[\s\-_/()]+/).filter(Boolean);
  if (tokens.includes(q)) return 450;
  if (tokens.some((t) => t.startsWith(q))) return 320;
  if (name.includes(q)) return 200;
  if (subcat.includes(q) || cat.includes(q)) return 50;

  return -1;
}

export function rankExercises<T extends SearchableExercise>(
  exercises: T[],
  rawQuery: string,
  options?: { excludeArchived?: boolean; limit?: number }
): T[] {
  const excludeArchived = options?.excludeArchived ?? true;
  const q = rawQuery.trim().toLowerCase();

  const filtered = exercises.filter((ex) => {
    if (excludeArchived && ex?.isArchived) return false;
    if (!q) return true;
    return scoreExerciseMatch(ex, q) >= 0;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (q) {
      const scoreDiff = scoreExerciseMatch(b, q) - scoreExerciseMatch(a, q);
      if (scoreDiff !== 0) return scoreDiff;
    }
    const nameA = String(a?.name || "");
    const nameB = String(b?.name || "");
    if (q && nameA.length !== nameB.length) {
      return nameA.length - nameB.length;
    }
    return nameA.localeCompare(nameB);
  });

  return typeof options?.limit === "number" ? sorted.slice(0, options.limit) : sorted;
}