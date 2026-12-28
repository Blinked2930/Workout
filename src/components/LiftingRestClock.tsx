// src/components/LiftingRestClock.tsx
import React, { useState } from "react";
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import UndoIcon from "@mui/icons-material/Undo";
import {
  formatClockSeconds,
  timesSets,
  INTERRUPTED_THRESHOLD_SEC,
  type RestClockMode,
  type useLiftingRestClock,
} from "../hooks/useLiftingRestClock";
import { averageRest, type TrackedSets } from "../utils/setTracker";

const PRESETS = [60, 90, 120, 180, 240, 300];
const RAMP_STEPS = [15, 30, 45, 60];
const NAV_HEIGHT = 76;

const MODES: { value: RestClockMode; label: string; hint: string }[] = [
  { value: "timer", label: "Timer", hint: "Times each set, then counts down your rest and dings." },
  { value: "stopwatch", label: "Stopwatch", hint: "Counts up. Rest as long as you need." },
  { value: "ramp", label: "Ramp", hint: "Each rest is longer than the last." },
  { value: "emom", label: "EMOM", hint: "Dings at the start of every round." },
];

const COLOR = { idle: "#8a8a9a", rest: "#00d4ff", over: "#ffb800", go: "#00e096" };

const flatButton = (selected: boolean) => ({
  py: 1,
  borderRadius: 1.5,
  fontSize: "0.85rem",
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
  color: selected ? COLOR.rest : "text.secondary",
  bgcolor: selected ? "rgba(0,212,255,0.14)" : "rgba(255,255,255,0.05)",
});

/** Accepts "1:45", a number of minutes up to 15, or a larger number of seconds. */
function parseClockInput(text: string): number | null {
  const [minutes, seconds] = text.trim().split(":").map(Number);
  const total =
    seconds !== undefined ? minutes * 60 + seconds : minutes <= 15 ? minutes * 60 : minutes;
  return Number.isFinite(total) && total >= 15 ? Math.round(total) : null;
}

function ProgressRing({ fraction, color, children }: {
  fraction: number;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <Box sx={{ position: "relative", width: "min(68vw, 36vh, 320px)", aspectRatio: "1", mx: "auto" }}>
      <Box
        component="svg"
        viewBox="0 0 100 100"
        aria-hidden
        sx={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}
      >
        <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="3" />
        <circle
          cx="50" cy="50" r="47" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"
          pathLength={1} strokeDasharray={1} strokeDashoffset={1 - fraction}
          style={{
            transition: "stroke-dashoffset 0.25s linear, stroke 0.3s ease",
            opacity: fraction > 0 ? 1 : 0,
          }}
        />
      </Box>
      <Box
        sx={{
          position: "absolute", inset: 0, display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", textAlign: "center",
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

/**
 * The rest clock: a bar docked above the navigation that opens into a full-screen view.
 * It follows one exercise and counts its sets as the user alternates lifting and resting.
 */
export function LiftingRestClock({
  clock,
  exercise,
  exercises,
  tracked,
  onSelectExercise,
  onSetDone,
  onStartSet,
  onUndoSet,
  onResetExercise,
  onLogExercise,
}: {
  clock: ReturnType<typeof useLiftingRestClock>;
  /** The exercise being tracked, or null when everything in the session is done. */
  exercise: string | null;
  exercises: string[];
  tracked: TrackedSets;
  onSelectExercise: (name: string) => void;
  onSetDone: () => void;
  onStartSet: () => void;
  onUndoSet: () => void;
  /** Clears every counted set and rest for the exercise, and stops the clock. */
  onResetExercise: () => void;
  onLogExercise: () => void;
}) {
  const { mode, inSet, lastSetSec, targetSeconds, effectiveTargetSec, running, elapsedSec, remainingSec, isOvertime } = clock;
  const [expanded, setExpanded] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const isActive = running || elapsedSec > 0;
  const countsSets = exercise !== null && mode !== "emom";
  const nextSet = tracked.sets + 1;
  const average = averageRest(tracked);

  const countsUp = mode === "stopwatch" || inSet;

  const display =
    countsUp
      ? formatClockSeconds(elapsedSec)
      : mode === "emom"
        ? formatClockSeconds(clock.emomRemainingSec)
        : isOvertime
          ? `+${formatClockSeconds(-remainingSec)}`
          : formatClockSeconds(remainingSec);

  const fraction = !isActive
    ? 0
    : countsUp
      ? (elapsedSec % 60) / 60
      : mode === "emom"
        ? clock.emomRemainingSec / targetSeconds
        : isOvertime
          ? 1
          : remainingSec / effectiveTargetSec;

  const color = !isActive ? COLOR.idle : inSet ? COLOR.go : isOvertime ? COLOR.over : COLOR.rest;

  const status =
    mode === "emom"
      ? isActive ? `Round ${clock.emomRound}` : "EMOM"
      : !isActive
        ? countsSets && tracked.sets > 0 && !timesSets(mode) ? `Set ${nextSet} in progress` : "Ready"
        : !running
          ? "Paused"
          : inSet
            ? countsSets ? `Set ${nextSet} in progress` : "Set in progress"
            : elapsedSec >= INTERRUPTED_THRESHOLD_SEC
              ? "Long break"
              : isOvertime
                ? "Rest is up"
                : countsSets && tracked.sets > 0 ? `Rest before set ${nextSet}` : "Resting";

  const lastSet = lastSetSec !== null ? `Last set ${formatClockSeconds(lastSetSec)}` : null;

  const primary = countsSets
    ? !inSet && (isActive || timesSets(mode))
      ? { label: `Start set ${nextSet}`, onClick: onStartSet, color: COLOR.go }
      : { label: `Set ${nextSet} done`, onClick: onSetDone, color: COLOR.rest }
    : running
      ? { label: "Pause", onClick: clock.pause, color: COLOR.rest }
      : { label: elapsedSec > 0 ? "Resume" : "Start", onClick: clock.start, color: COLOR.rest };

  const primarySx = {
    bgcolor: primary.color,
    background: primary.color,
    color: "#0d0d0f",
    fontWeight: 800,
    boxShadow: "none",
    whiteSpace: "nowrap",
    "&:hover": { background: primary.color, boxShadow: "none", filter: "brightness(1.08)" },
  };

  const applyCustomTime = () => {
    const seconds = parseClockInput(customInput);
    if (seconds === null) return;
    clock.setTargetSeconds(seconds);
    setCustomInput("");
  };

  return (
    <>
      {/* Docked bar */}
      <Box
        sx={{
          position: "fixed", left: 0, right: 0, bottom: NAV_HEIGHT, zIndex: 90,
          bgcolor: "#1a1b20", borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <Box
          sx={{
            height: 3, bgcolor: color, transformOrigin: "left",
            transform: `scaleX(${fraction})`, transition: "transform 0.25s linear, background-color 0.3s",
          }}
        />
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1, maxWidth: 900, mx: "auto" }}>
          <ButtonBase
            onClick={() => setExpanded(true)}
            aria-label="Open rest clock"
            sx={{ flex: 1, minWidth: 0, gap: 1.5, justifyContent: "flex-start", textAlign: "left", borderRadius: 1 }}
          >
            <Typography
              sx={{
                fontSize: "1.7rem", fontWeight: 800, lineHeight: 1.2, minWidth: "4.2rem",
                fontVariantNumeric: "tabular-nums", color,
              }}
            >
              {display}
            </Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.88rem", lineHeight: 1.3 }}>
                {exercise ?? "Rest clock"}
              </Typography>
              <Typography noWrap sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
                {lastSet ? `${lastSet} · ${status}` : status}
              </Typography>
            </Box>
          </ButtonBase>
          <Button variant="contained" onClick={primary.onClick} sx={{ ...primarySx, px: 2, py: 1, fontSize: "0.88rem", flexShrink: 0 }}>
            {primary.label}
          </Button>
        </Box>
      </Box>

      {/* Full-screen view */}
      <Dialog
        fullScreen
        open={expanded}
        onClose={() => setExpanded(false)}
        PaperProps={{ sx: { bgcolor: "#0d0d0f", background: "#0d0d0f", border: "none", borderRadius: 0 } }}
      >
        <Box
          sx={{
            minHeight: "100%", width: "100%", maxWidth: 460, mx: "auto", px: 2.5,
            pt: "max(12px, env(safe-area-inset-top))", pb: "max(12px, env(safe-area-inset-bottom))",
            display: "flex", flexDirection: "column", gap: 2.5,
          }}
        >
          <Box sx={{ display: "grid", gridTemplateColumns: "40px 1fr 40px", alignItems: "center" }}>
            <IconButton onClick={() => setExpanded(false)} aria-label="Close rest clock" edge="start">
              <KeyboardArrowDownIcon />
            </IconButton>
            {exercise ? (
              <Button
                onClick={(e) => setMenuAnchor(e.currentTarget)}
                endIcon={exercises.length > 1 ? <ArrowDropDownIcon /> : undefined}
                disabled={exercises.length < 2}
                sx={{ color: "text.primary", minWidth: 0, justifySelf: "center", maxWidth: "100%", "&.Mui-disabled": { color: "text.primary" } }}
              >
                <Typography noWrap component="span" sx={{ fontWeight: 800, fontSize: "1.05rem" }}>{exercise}</Typography>
              </Button>
            ) : (
              <Typography sx={{ fontWeight: 800, textAlign: "center" }}>Rest clock</Typography>
            )}
            <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
              {exercises.map((name) => (
                <MenuItem
                  key={name}
                  selected={name === exercise}
                  onClick={() => { onSelectExercise(name); setMenuAnchor(null); }}
                >
                  {name}
                </MenuItem>
              ))}
            </Menu>
          </Box>

          <Box>
            <ToggleButtonGroup
              exclusive fullWidth size="small" value={mode} aria-label="Clock mode"
              onChange={(_, value) => value && clock.setMode(value)}
              sx={{
                bgcolor: "rgba(255,255,255,0.05)", borderRadius: 1.5, p: 0.5,
                "& .MuiToggleButton-root": {
                  border: "none", borderRadius: "6px !important", py: 0.75, textTransform: "none",
                  fontWeight: 700, fontSize: "0.82rem", color: "text.secondary",
                  "&.Mui-selected": { bgcolor: "rgba(255,255,255,0.12)", color: "text.primary" },
                },
              }}
            >
              {MODES.map(({ value, label }) => (
                <ToggleButton key={value} value={value}>{label}</ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Typography sx={{ mt: 1, textAlign: "center", fontSize: "0.8rem", color: "text.secondary" }}>
              {MODES.find((m) => m.value === mode)?.hint}
            </Typography>
          </Box>

          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 2.5 }}>
            <ProgressRing fraction={fraction} color={color}>
              <Typography
                role="timer"
                sx={{
                  fontSize: "min(20vw, 10.5vh, 5.6rem)", fontWeight: 800, lineHeight: 1,
                  letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums",
                  color: isActive ? color : "text.primary",
                }}
              >
                {display}
              </Typography>
              <Typography sx={{ mt: 1, fontWeight: 700, fontSize: "0.95rem" }}>{status}</Typography>
              {!countsUp && isActive && (
                <Typography sx={{ color: "text.secondary", fontSize: "0.8rem", fontVariantNumeric: "tabular-nums" }}>
                  {mode === "emom"
                    ? `${formatClockSeconds(elapsedSec)} total`
                    : `of ${formatClockSeconds(effectiveTargetSec)}`}
                </Typography>
              )}
              {lastSet && (
                <Typography sx={{ mt: 0.5, color: COLOR.go, fontWeight: 700, fontSize: "0.9rem", fontVariantNumeric: "tabular-nums" }}>
                  {lastSet}
                </Typography>
              )}
            </ProgressRing>

            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 1.5 }}>
              {!countsUp && (
                <Button onClick={() => clock.nudgeSeconds(-15)} sx={{ color: "text.secondary" }}>−15s</Button>
              )}
              <IconButton
                onClick={running ? clock.pause : clock.start}
                aria-label={running ? "Pause" : "Start clock"}
                sx={{ bgcolor: "rgba(255,255,255,0.08)", width: 48, height: 48 }}
              >
                {running ? <PauseIcon /> : <PlayArrowIcon />}
              </IconButton>
              <IconButton
                onClick={clock.reset} disabled={!isActive} aria-label="Reset clock"
                sx={{ bgcolor: "rgba(255,255,255,0.08)", width: 48, height: 48 }}
              >
                <RestartAltIcon />
              </IconButton>
              {!countsUp && (
                <Button onClick={() => clock.nudgeSeconds(15)} sx={{ color: "text.secondary" }}>+15s</Button>
              )}
            </Box>

            {mode !== "stopwatch" && (
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 1 }}>
                {PRESETS.map((sec) => (
                  <ButtonBase
                    key={sec} onClick={() => clock.setTargetSeconds(sec)}
                    aria-pressed={targetSeconds === sec} sx={flatButton(targetSeconds === sec)}
                  >
                    {formatClockSeconds(sec)}
                  </ButtonBase>
                ))}
                <TextField
                  size="small" placeholder="Custom, e.g. 1:45" value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyCustomTime()}
                  onBlur={applyCustomTime}
                  inputProps={{ "aria-label": "Custom rest time" }}
                  sx={{ gridColumn: "span 2", "& .MuiInputBase-input": { py: 1, fontSize: "0.85rem", textAlign: "center" } }}
                />
                {mode === "ramp" && RAMP_STEPS.map((step) => (
                  <ButtonBase
                    key={step} onClick={() => clock.setRampStepSeconds(step)}
                    aria-pressed={clock.rampStepSeconds === step} sx={flatButton(clock.rampStepSeconds === step)}
                  >
                    +{step}s/set
                  </ButtonBase>
                ))}
              </Box>
            )}
          </Box>

          {countsSets && tracked.sets > 0 && (
            <Box>
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                  {tracked.sets} {tracked.sets === 1 ? "set" : "sets"} done
                  {average !== undefined && ` · ${formatClockSeconds(average)} average rest`}
                </Typography>
                {tracked.rests.length > 1 && (
                  <Typography noWrap sx={{ color: "text.secondary", fontSize: "0.78rem", fontVariantNumeric: "tabular-nums" }}>
                    {tracked.rests.map(formatClockSeconds).join("  ·  ")}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between", mx: -1 }}>
                <Button size="small" startIcon={<UndoIcon />} onClick={onUndoSet} sx={{ color: "text.secondary", fontSize: "0.82rem" }}>
                  Undo set
                </Button>
                <Button size="small" startIcon={<RestartAltIcon />} onClick={() => setConfirmingReset(true)} sx={{ color: "text.secondary", fontSize: "0.82rem" }}>
                  Reset exercise
                </Button>
              </Box>
            </Box>
          )}

          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, position: "sticky", bottom: 0, py: 1, bgcolor: "#0d0d0f" }}>
            <Button fullWidth variant="contained" onClick={primary.onClick} sx={{ ...primarySx, py: 1.75, fontSize: "1.1rem" }}>
              {primary.label}
            </Button>
            {exercise && (
              <Button
                fullWidth
                onClick={() => { setExpanded(false); onLogExercise(); }}
                sx={{ color: "text.secondary" }}
              >
                Finish and log {exercise}
              </Button>
            )}
          </Box>
        </Box>
      </Dialog>

      <Dialog open={confirmingReset} onClose={() => setConfirmingReset(false)} maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>Reset {exercise}?</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "text.secondary", fontSize: "0.9rem" }}>
            This clears its counted sets and rest times, and starts again from set 1.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmingReset(false)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => { onResetExercise(); setConfirmingReset(false); }}>
            Reset
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
