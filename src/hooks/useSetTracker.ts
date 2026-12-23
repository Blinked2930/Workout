// src/hooks/useSetTracker.ts
import { useCallback, useEffect, useState } from "react";
import { NO_SETS, type TrackedSets } from "../utils/setTracker";

const STORAGE_KEY = "manual_set_tracker";

/** Sets counted so far for each exercise in the session. Survives closing the app. */
export function useSetTracker() {
  const [byExercise, setByExercise] = useState<Record<string, TrackedSets>>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(byExercise));
  }, [byExercise]);

  const get = (exercise: string): TrackedSets => byExercise[exercise] ?? NO_SETS;

  const update = useCallback((exercise: string, change: (tracked: TrackedSets) => TrackedSets) => {
    setByExercise((prev) => ({ ...prev, [exercise]: change(prev[exercise] ?? NO_SETS) }));
  }, []);

  const clear = useCallback((exercise?: string) => {
    setByExercise((prev) => {
      if (exercise === undefined) return {};
      const next = { ...prev };
      delete next[exercise];
      return next;
    });
  }, []);

  return { get, update, clear };
}
