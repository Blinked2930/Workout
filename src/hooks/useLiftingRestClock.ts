// src/hooks/useLiftingRestClock.ts
import { useState, useEffect, useCallback, useRef } from "react";
import { playDing, unlockDing } from "../utils/ding";

export type RestClockMode = "timer" | "stopwatch" | "emom" | "ramp";

interface PersistedClockState {
  mode: RestClockMode;
  /** True while the clock is timing a set rather than a rest. */
  inSet: boolean;
  /** How long the set before the current rest took, or null if it wasn't timed. */
  lastSetSec: number | null;
  targetSeconds: number;
  rampStepSeconds: number;
  rampCount: number;
  running: boolean;
  startedAtMs: number | null;
  accumulatedMs: number;
  completedBeeped: boolean;
  lastEmomRound: number;
}

const STORAGE_KEY = "liftlog_rest_clock_v2";

/** A rest this long is flagged as a break rather than normal recovery. */
export const INTERRUPTED_THRESHOLD_SEC = 600;

/** Modes that time each set with a stopwatch between their rest countdowns. */
export function timesSets(mode: RestClockMode): boolean {
  return mode === "timer" || mode === "ramp";
}

export function formatClockSeconds(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, "0")}`;
}

function playRestCue(doublePulse = false) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(doublePulse ? [120, 70, 120, 70, 180] : [120, 80, 120]);
    }
  } catch {
    // Ignore vibration blocks on restricted mobile browsers
  }
  void playDing(doublePulse ? 2 : 1);
}

function loadInitialState(): PersistedClockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const validMode: RestClockMode =
        parsed.mode === "stopwatch" || parsed.mode === "emom" || parsed.mode === "ramp"
          ? parsed.mode
          : "timer";
      return {
        mode: validMode,
        inSet: Boolean(parsed.inSet) && timesSets(validMode),
        lastSetSec: typeof parsed.lastSetSec === "number" ? parsed.lastSetSec : null,
        targetSeconds: typeof parsed.targetSeconds === "number" ? parsed.targetSeconds : 120,
        rampStepSeconds: typeof parsed.rampStepSeconds === "number" ? parsed.rampStepSeconds : 15,
        rampCount: typeof parsed.rampCount === "number" ? parsed.rampCount : 0,
        running: Boolean(parsed.running),
        startedAtMs: typeof parsed.startedAtMs === "number" ? parsed.startedAtMs : null,
        accumulatedMs: typeof parsed.accumulatedMs === "number" ? parsed.accumulatedMs : 0,
        completedBeeped: Boolean(parsed.completedBeeped),
        lastEmomRound: typeof parsed.lastEmomRound === "number" ? parsed.lastEmomRound : 0,
      };
    }
  } catch {
    // Fallback
  }
  return {
    mode: "timer",
    inSet: false,
    lastSetSec: null,
    targetSeconds: 120,
    rampStepSeconds: 15,
    rampCount: 0,
    running: false,
    startedAtMs: null,
    accumulatedMs: 0,
    completedBeeped: false,
    lastEmomRound: 0,
  };
}

export function useLiftingRestClock() {
  const [state, setState] = useState<PersistedClockState>(loadInitialState);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const beepedRef = useRef(state.completedBeeped);
  const emomRoundRef = useRef(state.lastEmomRound);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  // Any tap counts, so a clock restored after a reload can ding too.
  useEffect(() => {
    document.addEventListener("click", unlockDing, true);
    return () => document.removeEventListener("click", unlockDing, true);
  }, []);

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.running]);

  const elapsedMs =
    state.accumulatedMs +
    (state.running && state.startedAtMs ? Math.max(0, nowMs - state.startedAtMs) : 0);
  const elapsedSec = Math.floor(elapsedMs / 1000);

  const effectiveTargetSec =
    state.mode === "ramp"
      ? Math.max(15, state.targetSeconds + state.rampCount * state.rampStepSeconds)
      : state.targetSeconds;

  const emomIntervalSec = Math.max(15, state.targetSeconds);
  const emomRound = Math.floor(elapsedSec / emomIntervalSec) + 1;
  const emomRemainingSec = emomIntervalSec - (elapsedSec % emomIntervalSec);

  const remainingSec = effectiveTargetSec - elapsedSec;
  const isCountdown = timesSets(state.mode) && !state.inSet;
  const isOvertime = isCountdown && remainingSec <= 0 && elapsedSec > 0;

  useEffect(() => {
    if (
      isCountdown &&
      state.running &&
      remainingSec <= 0 &&
      !beepedRef.current
    ) {
      beepedRef.current = true;
      playRestCue(true);
      setState((prev) => ({ ...prev, completedBeeped: true }));
    }
  }, [isCountdown, state.running, remainingSec]);

  useEffect(() => {
    if (state.mode === "emom" && state.running && elapsedSec > 0 && emomRound > Math.max(1, emomRoundRef.current)) {
      emomRoundRef.current = emomRound;
      playRestCue(false);
      setState((prev) => ({ ...prev, lastEmomRound: emomRound }));
    }
  }, [state.mode, state.running, elapsedSec, emomRound]);

  /** Starts the clock, or resumes it when paused. */
  const start = useCallback(() => {
    const t = Date.now();
    setNowMs(t);
    setState((prev) => (prev.running ? prev : { ...prev, running: true, startedAtMs: t }));
  }, []);

  /** Starts a fresh rest from zero. In ramp mode each earlier rest lengthens the target. */
  const startRest = useCallback((earlierRests: number) => {
    const t = Date.now();
    beepedRef.current = false;
    emomRoundRef.current = 0;
    setNowMs(t);
    setState((prev) => ({
      ...prev,
      inSet: false,
      lastSetSec: prev.inSet
        ? Math.floor((prev.accumulatedMs + (prev.startedAtMs ? Math.max(0, t - prev.startedAtMs) : 0)) / 1000)
        : null,
      running: true,
      startedAtMs: t,
      accumulatedMs: 0,
      completedBeeped: false,
      lastEmomRound: 0,
      rampCount: earlierRests,
    }));
  }, []);

  /** Ends the rest. Modes that time sets then count up from zero; the others stop. */
  const startSet = useCallback(() => {
    const t = Date.now();
    beepedRef.current = false;
    emomRoundRef.current = 0;
    setNowMs(t);
    setState((prev) => {
      const inSet = timesSets(prev.mode);
      return {
        ...prev,
        inSet,
        lastSetSec: null,
        running: inSet,
        startedAtMs: inSet ? t : null,
        accumulatedMs: 0,
        completedBeeped: false,
        lastEmomRound: 0,
      };
    });
  }, []);

  const pause = useCallback(() => {
    const t = Date.now();
    setNowMs(t);
    setState((prev) => {
      if (!prev.running || !prev.startedAtMs) return prev;
      return {
        ...prev,
        running: false,
        startedAtMs: null,
        accumulatedMs: prev.accumulatedMs + Math.max(0, t - prev.startedAtMs),
      };
    });
  }, []);

  const reset = useCallback(() => {
    beepedRef.current = false;
    emomRoundRef.current = 0;
    setNowMs(Date.now());
    setState((prev) => ({
      ...prev,
      inSet: false,
      lastSetSec: null,
      running: false,
      startedAtMs: null,
      accumulatedMs: 0,
      completedBeeped: false,
      lastEmomRound: 0,
    }));
  }, []);

  const nudgeSeconds = useCallback((deltaSec: number) => {
    beepedRef.current = false;
    setState((prev) => ({
      ...prev,
      targetSeconds: Math.max(15, prev.targetSeconds + deltaSec),
      completedBeeped: false,
    }));
  }, []);

  /**
   * Keeps the current rest or set running, except that EMOM rounds always start from
   * zero and a set stops when the new mode doesn't time sets.
   */
  const setMode = useCallback((mode: RestClockMode) => {
    beepedRef.current = false;
    emomRoundRef.current = 0;
    setState((prev) => ({
      ...prev,
      mode,
      completedBeeped: false,
      lastEmomRound: 0,
      ...((mode === "emom" || prev.mode === "emom" || (prev.inSet && !timesSets(mode))) && {
        inSet: false,
        lastSetSec: null,
        running: false,
        startedAtMs: null,
        accumulatedMs: 0,
      }),
    }));
  }, []);

  const setTargetSeconds = useCallback((sec: number) => {
    beepedRef.current = false;
    emomRoundRef.current = 0;
    setState((prev) => ({
      ...prev,
      targetSeconds: Math.max(15, sec),
      completedBeeped: false,
      lastEmomRound: 0,
    }));
  }, []);

  const setRampStepSeconds = useCallback((stepSec: number) => {
    setState((prev) => ({
      ...prev,
      rampStepSeconds: Math.max(5, Math.min(180, stepSec)),
    }));
  }, []);

  return {
    mode: state.mode,
    inSet: state.inSet,
    lastSetSec: state.lastSetSec,
    targetSeconds: state.targetSeconds,
    effectiveTargetSec,
    rampStepSeconds: state.rampStepSeconds,
    emomRound,
    emomRemainingSec,
    running: state.running,
    elapsedSec,
    remainingSec,
    isOvertime,
    start,
    startRest,
    startSet,
    pause,
    reset,
    nudgeSeconds,
    setMode,
    setTargetSeconds,
    setRampStepSeconds,
  };
}

