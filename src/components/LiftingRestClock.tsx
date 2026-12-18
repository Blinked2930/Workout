// src/components/LiftingRestClock.tsx
import React, { useState, useEffect, useCallback, useRef } from "react";
import { Box, Paper, Typography, IconButton, Chip, ToggleButton, ToggleButtonGroup } from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import CheckIcon from "@mui/icons-material/Check";
import TimerIcon from "@mui/icons-material/Timer";
import AvTimerIcon from "@mui/icons-material/AvTimer";

export type RestClockMode = "timer" | "stopwatch";

export interface RestTelemetryPayload {
  restSeconds: number;
  restTargetSeconds?: number;
  restMode: RestClockMode;
  restInterrupted: boolean;
}

interface PersistedClockState {
  mode: RestClockMode;
  targetSeconds: number;
  running: boolean;
  startedAtMs: number | null;
  accumulatedMs: number;
  completedBeeped: boolean;
}

const STORAGE_KEY = "liftlog_rest_clock_v1";
const PRESETS = [60, 90, 120, 180];
const INTERRUPTED_THRESHOLD_SEC = 600;

export function formatClockSeconds(totalSec: number, showSign = false): string {
  const abs = Math.max(0, Math.floor(Math.abs(totalSec)));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const prefix = showSign ? (totalSec < 0 ? "+" : "") : totalSec < 0 ? "-" : "";
  return `${prefix}${mins}:${secs.toString().padStart(2, "0")}`;
}

function playRestCue() {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([120, 80, 120]);
    }
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio/vibration blocks on restricted mobile browsers
  }
}

function loadInitialState(): PersistedClockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode: parsed.mode === "stopwatch" ? "stopwatch" : "timer",
        targetSeconds: typeof parsed.targetSeconds === "number" ? parsed.targetSeconds : 120,
        running: Boolean(parsed.running),
        startedAtMs: typeof parsed.startedAtMs === "number" ? parsed.startedAtMs : null,
        accumulatedMs: typeof parsed.accumulatedMs === "number" ? parsed.accumulatedMs : 0,
        completedBeeped: Boolean(parsed.completedBeeped),
      };
    }
  } catch {
    // Fallback
  }
  return {
    mode: "timer",
    targetSeconds: 120,
    running: false,
    startedAtMs: null,
    accumulatedMs: 0,
    completedBeeped: false,
  };
}

export function useLiftingRestClock() {
  const [state, setState] = useState<PersistedClockState>(loadInitialState);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const beepedRef = useRef(state.completedBeeped);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.running]);

  const elapsedMs = state.accumulatedMs + (state.running && state.startedAtMs ? Math.max(0, nowMs - state.startedAtMs) : 0);
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const remainingSec = state.targetSeconds - elapsedSec;
  const isOvertime = state.mode === "timer" && remainingSec <= 0 && elapsedSec > 0;

  useEffect(() => {
    if (state.mode === "timer" && state.running && remainingSec <= 0 && !beepedRef.current) {
      beepedRef.current = true;
      playRestCue();
      setState((prev) => ({ ...prev, completedBeeped: true }));
    }
  }, [state.mode, state.running, remainingSec]);

  const start = useCallback((overrideMode?: RestClockMode, overrideTargetSec?: number) => {
    const t = Date.now();
    beepedRef.current = false;
    setNowMs(t);
    setState((prev) => ({
      mode: overrideMode ?? prev.mode,
      targetSeconds: overrideTargetSec ?? prev.targetSeconds,
      running: true,
      startedAtMs: t,
      accumulatedMs: prev.running ? prev.accumulatedMs : prev.accumulatedMs,
      completedBeeped: false,
    }));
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
    setNowMs(Date.now());
    setState((prev) => ({
      ...prev,
      running: false,
      startedAtMs: null,
      accumulatedMs: 0,
      completedBeeped: false,
    }));
  }, []);

  const nudgeSeconds = useCallback((deltaSec: number) => {
    setState((prev) => {
      if (prev.mode === "timer") {
        const nextTarget = Math.max(15, prev.targetSeconds + deltaSec);
        return { ...prev, targetSeconds: nextTarget, completedBeeped: false };
      }
      const nextAcc = Math.max(0, prev.accumulatedMs + deltaSec * 1000);
      return { ...prev, accumulatedMs: nextAcc };
    });
  }, []);

  const setMode = useCallback((mode: RestClockMode) => {
    beepedRef.current = false;
    setState((prev) => ({
      ...prev,
      mode,
      running: false,
      startedAtMs: null,
      accumulatedMs: 0,
      completedBeeped: false,
    }));
  }, []);

  const setTargetSeconds = useCallback((sec: number) => {
    beepedRef.current = false;
    setState((prev) => ({
      ...prev,
      targetSeconds: Math.max(15, sec),
      completedBeeped: false,
    }));
  }, []);

  const consumeRestTelemetry = useCallback((): RestTelemetryPayload | null => {
    const t = Date.now();
    const totalMs =
      state.accumulatedMs + (state.running && state.startedAtMs ? Math.max(0, t - state.startedAtMs) : 0);
    const sec = Math.floor(totalMs / 1000);
    if (sec <= 0) return null;

    const payload: RestTelemetryPayload = {
      restSeconds: sec,
      restTargetSeconds: state.mode === "timer" ? state.targetSeconds : undefined,
      restMode: state.mode,
      restInterrupted: sec >= INTERRUPTED_THRESHOLD_SEC,
    };
    reset();
    return payload;
  }, [state, reset]);

  return {
    mode: state.mode,
    targetSeconds: state.targetSeconds,
    running: state.running,
    elapsedSec,
    remainingSec,
    isOvertime,
    start,
    pause,
    reset,
    nudgeSeconds,
    setMode,
    setTargetSeconds,
    consumeRestTelemetry,
  };
}

export function LiftingRestClock({
  clock,
  onAttachToNextSet,
}: {
  clock: ReturnType<typeof useLiftingRestClock>;
  onAttachToNextSet?: (payload: RestTelemetryPayload) => void;
}) {
  const {
    mode,
    targetSeconds,
    running,
    elapsedSec,
    remainingSec,
    isOvertime,
    start,
    pause,
    reset,
    nudgeSeconds,
    setMode,
    setTargetSeconds,
    consumeRestTelemetry,
  } = clock;

  const displaySec = mode === "timer" ? (isOvertime ? -(elapsedSec - targetSeconds) : remainingSec) : elapsedSec;
  const fillPct =
    mode === "timer"
      ? Math.max(0, Math.min(100, (remainingSec / Math.max(targetSeconds, 1)) * 100))
      : Math.min(100, ((elapsedSec % 60) / 60) * 100);

  const accent = isOvertime ? "#b06aff" : running ? "#00d4ff" : elapsedSec > 0 ? "#00e096" : "#8a8a9a";

  const handleAttach = () => {
    const payload = consumeRestTelemetry();
    if (payload && onAttachToNextSet) {
      onAttachToNextSet(payload);
    }
  };

  return (
    <Paper
      sx={{
        position: "relative",
        overflow: "hidden",
        borderRadius: 2,
        p: 1.75,
        bgcolor: "rgba(18, 20, 26, 0.92)",
        border: `1px solid ${accent}55`,
        backdropFilter: "blur(12px)",
      }}
    >
      {/* Liquid progress backdrop matching Volume.tsx */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        <Box
          sx={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: `${fillPct}%`,
            background: `linear-gradient(to top, ${accent}24 0%, ${accent}05 100%)`,
            transition: "height 0.25s linear",
          }}
        />
      </Box>

      <Box sx={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 1.25 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={mode}
            onChange={(_, v) => v && setMode(v)}
            sx={{
              "& .MuiToggleButton-root": {
                py: 0.4,
                px: 1.1,
                fontSize: "0.72rem",
                fontWeight: 800,
                color: "text.secondary",
                borderColor: "rgba(255,255,255,0.1)",
                "&.Mui-selected": { bgcolor: "rgba(0,212,255,0.16)", color: "#00d4ff" },
              },
            }}
          >
            <ToggleButton value="timer">
              <TimerIcon sx={{ fontSize: "0.9rem", mr: 0.4 }} /> Rest
            </ToggleButton>
            <ToggleButton value="stopwatch">
              <AvTimerIcon sx={{ fontSize: "0.9rem", mr: 0.4 }} /> Stopwatch
            </ToggleButton>
          </ToggleButtonGroup>

          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            {elapsedSec > 0 && onAttachToNextSet && (
              <Chip
                size="small"
                icon={<CheckIcon sx={{ fontSize: "0.85rem !important" }} />}
                label="Use Rest"
                onClick={handleAttach}
                sx={{
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: "0.7rem",
                  bgcolor: "rgba(0,224,150,0.16)",
                  color: "#00e096",
                  border: "1px solid rgba(0,224,150,0.4)",
                }}
              />
            )}
            <IconButton size="small" onClick={() => nudgeSeconds(-15)} sx={{ color: "text.secondary", fontSize: "0.72rem", fontWeight: 800 }}>
              -15s
            </IconButton>
            <IconButton size="small" onClick={() => nudgeSeconds(15)} sx={{ color: "text.secondary", fontSize: "0.72rem", fontWeight: 800 }}>
              +15s
            </IconButton>
          </Box>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
          <Box>
            <Typography
              sx={{
                fontSize: "2rem",
                fontWeight: 900,
                lineHeight: 1,
                fontVariantNumeric: "tabular-nums",
                color: accent,
              }}
            >
              {formatClockSeconds(displaySec, isOvertime)}
            </Typography>
            <Typography sx={{ fontSize: "0.68rem", color: "text.secondary", fontWeight: 700, mt: 0.35 }}>
              {mode === "timer"
                ? isOvertime
                  ? `Overtime · Target ${formatClockSeconds(targetSeconds)}`
                  : `Target ${formatClockSeconds(targetSeconds)} · Elapsed ${formatClockSeconds(elapsedSec)}`
                : "Actual rest / recovery stopwatch"}
              {elapsedSec >= INTERRUPTED_THRESHOLD_SEC ? " · Flagged as 10m+ break" : ""}
            </Typography>
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <IconButton
              onClick={() => (running ? pause() : start())}
              sx={{
                bgcolor: accent,
                color: "#0d0d0f",
                "&:hover": { bgcolor: accent, opacity: 0.9 },
              }}
            >
              {running ? <PauseIcon /> : <PlayArrowIcon />}
            </IconButton>
            <IconButton onClick={reset} sx={{ color: "text.secondary", border: "1px solid rgba(255,255,255,0.1)" }}>
              <RestartAltIcon />
            </IconButton>
          </Box>
        </Box>

        {mode === "timer" && (
          <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
            {PRESETS.map((sec) => (
              <Chip
                key={sec}
                size="small"
                label={formatClockSeconds(sec)}
                onClick={() => setTargetSeconds(sec)}
                sx={{
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.7rem",
                  bgcolor: targetSeconds === sec ? "rgba(0,212,255,0.16)" : "rgba(255,255,255,0.04)",
                  color: targetSeconds === sec ? "#00d4ff" : "text.secondary",
                }}
              />
            ))}
          </Box>
        )}
      </Box>
    </Paper>
  );
}