// src/pages/Progress.tsx
import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Box, Typography, Paper, Chip, TextField, InputAdornment,
  List, ListItemButton, ListItemText, Divider, Button, ToggleButton, ToggleButtonGroup,
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Snackbar, Alert,
  FormControl, InputLabel, Select, MenuItem,
} from "@mui/material";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { format } from "date-fns";
import { enGB } from "date-fns/locale";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import SearchIcon from "@mui/icons-material/Search";
import CloseIcon from "@mui/icons-material/Close";
import AddTaskIcon from "@mui/icons-material/AddTask";
import { useUnit } from "../context/UnitContext";
import { formatClockSeconds } from "../components/LiftingRestClock";

const WEIGHTED_METRICS = [
  { value: "e1rm", label: "Est. 1RM", color: "#00d4ff" },
  { value: "volume", label: "Volume", color: "#00e096" },
  { value: "weight", label: "Weight", color: "#ffb800" },
  { value: "reps", label: "Reps", color: "#ff6b35" },
  { value: "restSec", label: "Rest (s)", color: "#b06aff" },
];

const BODYWEIGHT_METRICS = [
  { value: "reps", label: "Max Reps/Set", color: "#00d4ff" },
  { value: "totalReps", label: "Total Reps", color: "#00e096" },
  { value: "sets", label: "Sets", color: "#ffb800" },
  { value: "restSec", label: "Rest (s)", color: "#b06aff" },
];

const EQUIPMENT_TYPES = [
  { value: "Barbell", emoji: "🏋️" },
  { value: "Dumbbell", emoji: "🫳" },
  { value: "Smith", emoji: "🦾" },
  { value: "Machine/Cable", emoji: "⚙️" },
  { value: "Bodyweight", emoji: "🤸" },
  { value: "Other", emoji: "⚡" },
];

const EQUIPMENT_EMOJIS: Record<string, string> = EQUIPMENT_TYPES.reduce((acc, curr) => {
  acc[curr.value] = curr.emoji;
  return acc;
}, {} as Record<string, string>);

function parseRestSeconds(raw: any): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

function CustomTooltip({ active, payload, label, isBW, unit }: any) {
  if (!active || !payload?.length) return null;
  const name = payload[0]?.name;
  const metricList = isBW ? BODYWEIGHT_METRICS : WEIGHTED_METRICS;
  const m = metricList.find((item) => item.value === name);
  const isWeightBased = !isBW && (name === "e1rm" || name === "weight" || name === "volume");
  const isRest = name === "restSec";
  const displayLabel = typeof label === "number" ? format(new Date(label), "MMM d, yyyy") : label;
  const rawVal = payload[0]?.value;

  if (rawVal === null || rawVal === undefined) {
    return (
      <Paper sx={{ px: 2, py: 1.5, borderRadius: 2 }}>
        <Typography sx={{ fontSize: "0.75rem", color: "text.secondary", mb: 0.25 }}>{displayLabel}</Typography>
        <Typography sx={{ fontWeight: 700, color: "text.secondary", fontSize: "0.9rem" }}>
          No rest logged
        </Typography>
      </Paper>
    );
  }

  const numericVal = Number(rawVal);

  return (
    <Paper sx={{ px: 2, py: 1.5, borderRadius: 2 }}>
      <Typography sx={{ fontSize: "0.75rem", color: "text.secondary", mb: 0.25 }}>{displayLabel}</Typography>
      <Typography sx={{ fontWeight: 800, color: m?.color ?? "#00d4ff", fontSize: "1rem" }}>
        {isRest
          ? `${formatClockSeconds(numericVal)} (${numericVal}s)`
          : `${numericVal.toFixed(isWeightBased ? 1 : 0)}${isWeightBased ? ` ${unit}` : ""}`}
      </Typography>
    </Paper>
  );
}

export default function Progress() {
  const { unit, toDisplay, toDB, displayWeight } = useUnit();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [selectedExercise, setSelectedExercise] = useState<string | null>(
    () => localStorage.getItem("progress_exercise")
  );
  const [search, setSearch] = useState(
    () => localStorage.getItem("progress_exercise") || ""
  );
  const [showList, setShowList] = useState(false);
  const [metric, setMetric] = useState(() => localStorage.getItem("progress_metric") || "e1rm");

  const [equipmentOverride, setEquipmentOverride] = useState<string | null>(() => {
    const savedEq = localStorage.getItem("progress_equipment");
    if (savedEq) {
      localStorage.removeItem("progress_equipment");
      return savedEq;
    }
    return null;
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);

  const [ghostWeight, setGhostWeight] = useState<string | number>("");
  const [ghostReps, setGhostReps] = useState<string | number>("");
  const [ghostSets, setGhostSets] = useState<string | number>("");

  const [logEquipment, setLogEquipment] = useState("Barbell");
  const [logWeight, setLogWeight] = useState<string | number>("");
  const [logReps, setLogReps] = useState<string | number>("");
  const [logSets, setLogSets] = useState<string | number>("");
  const [logRestSec, setLogRestSec] = useState<string>("");
  const [logRestMode, setLogRestMode] = useState<"timer" | "stopwatch">("timer");
  const [logNotes, setLogNotes] = useState<string>("");
  const [logTimestamp, setLogTimestamp] = useState<number>(Date.now());
  const [isSavingLog, setIsSavingLog] = useState(false);

  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const exercises = useQuery(api.exercises.getExercises, { category: "" });
  const allLifts = useQuery(api.lifts.getLifts, {});
  const updateSetMutation = useMutation(api.lifts.updateSet);
  const deleteSetMutation = useMutation(api.lifts.deleteSet);
  const logSetMutation = useMutation(api.lifts.logSet);

  useEffect(() => {
    if (selectedExercise) localStorage.setItem("progress_exercise", selectedExercise);
    else localStorage.removeItem("progress_exercise");
  }, [selectedExercise]);

  useEffect(() => {
    localStorage.setItem("progress_metric", metric);
  }, [metric]);

  const exercisesWithHistory = useMemo(() => {
    if (!allLifts) return new Set<string>();
    return new Set(allLifts.map((l) => l.exerciseName));
  }, [allLifts]);

  const filteredExercises = useMemo(() => {
    if (!exercises) return [];
    const withHistory = exercises.filter((e) => exercisesWithHistory.has(e.name));
    if (!search) return withHistory.slice(0, 30);
    return withHistory.filter((e) => e.name.toLowerCase().includes(search.toLowerCase())).slice(0, 25);
  }, [exercises, search, exercisesWithHistory]);

  const historyForSelected = useMemo(() => {
    if (!allLifts || !selectedExercise) return [];
    return allLifts
      .filter((l) => l.exerciseName === selectedExercise)
      .map((l) => {
        let eq = l.equipmentType;
        if (eq === "Machine" || eq === "Cable") eq = "Machine/Cable";
        return { ...l, equipmentType: eq };
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [allLifts, selectedExercise]);

  const availableEquipments = useMemo(() => {
    const types = new Set(
      historyForSelected.map((l) => l.equipmentType || (l.weight > 0 ? "Barbell" : "Bodyweight"))
    );
    return Array.from(types).sort();
  }, [historyForSelected]);

  const activeEquipment = useMemo(() => {
    if (equipmentOverride && availableEquipments.includes(equipmentOverride)) return equipmentOverride;
    return availableEquipments.includes("Barbell") ? "Barbell" : availableEquipments[0] || "Barbell";
  }, [availableEquipments, equipmentOverride]);

  const isBW = activeEquipment === "Bodyweight";

  useEffect(() => {
    if (isBW && !BODYWEIGHT_METRICS.find((m) => m.value === metric)) setMetric("reps");
    if (!isBW && !WEIGHTED_METRICS.find((m) => m.value === metric)) setMetric("e1rm");
  }, [isBW, metric]);

  const chartData = useMemo(() => {
    const sessions = historyForSelected
      .filter((l) => {
        const eq = l.equipmentType || (l.weight > 0 ? "Barbell" : "Bodyweight");
        return eq === activeEquipment;
      })
      .slice(-30);

    return sessions.map((l: any) => {
      const computedE1rm = l.e1rm ? l.e1rm : l.reps <= 1 ? l.weight : l.weight * (1 + l.reps / 30);
      const computedVolume = l.volume ? l.volume : l.weight * l.reps * l.sets;
      const normalizedRest = parseRestSeconds(l.restSeconds ?? l.restSec);

      return {
        date: format(new Date(l.timestamp), "MMM d"),
        timestamp: l.timestamp,
        e1rm: isBW ? 0 : Number(toDisplay(computedE1rm)),
        volume: isBW ? 0 : Number(toDisplay(computedVolume)),
        weight: isBW ? 0 : Number(toDisplay(l.weight)),
        reps: l.reps,
        sets: l.sets,
        totalReps: l.reps * l.sets,
        restSec: normalizedRest,
        rawSet: l,
      };
    });
  }, [historyForSelected, activeEquipment, isBW, toDisplay]);

  const activeSeriesData = useMemo(() => {
    if (metric !== "restSec") return chartData;
    return chartData.filter((d) => typeof d.restSec === "number" && d.restSec > 0);
  }, [chartData, metric]);

  const currentE1RM = chartData.length ? chartData[chartData.length - 1].e1rm : 0;
  const heaviestLift = chartData.length ? Math.max(...chartData.map((d) => d.weight)) : 0;
  const bestVolume = chartData.length ? Math.max(...chartData.map((d) => d.volume)) : 0;
  const e4RM = currentE1RM * (33 / 36);
  const e8RM = currentE1RM * (29 / 36);

  const restSamples = chartData.filter(
    (d): d is typeof d & { restSec: number } => typeof d.restSec === "number" && d.restSec > 0
  );
  const nonInterruptedRests = restSamples.filter((d) => !d.rawSet?.restInterrupted);
  const avgSource = nonInterruptedRests.length > 0 ? nonInterruptedRests : restSamples;
  const avgRestSec = avgSource.length
    ? Math.round(avgSource.reduce((acc, d) => acc + d.restSec, 0) / avgSource.length)
    : null;

  const strengthLifts = chartData.filter((d) => d.weight > 0 && d.reps >= 4 && d.reps <= 8).reverse();
  const hyperLifts = chartData.filter((d) => d.weight > 0 && d.reps >= 9).reverse();
  const lastStrength = strengthLifts[0]?.weight ?? null;
  const lastHyper = hyperLifts[0]?.weight ?? null;

  const bestMaxReps = chartData.length ? Math.max(...chartData.map((d) => d.reps)) : 0;
  const bestTotalReps = chartData.length ? Math.max(...chartData.map((d) => d.totalReps)) : 0;
  const mostSets = chartData.length ? Math.max(...chartData.map((d) => d.sets)) : 0;

  const currentMetricsList = isBW ? BODYWEIGHT_METRICS : WEIGHTED_METRICS;
  const selectedMetric = currentMetricsList.find((m) => m.value === metric) ?? currentMetricsList[0];

  const handleSelectExercise = (name: string) => {
    setSelectedExercise(name);
    setEquipmentOverride(null);
    setSearch(name);
    setShowList(false);
  };

  const handleClearSearch = () => {
    setSearch("");
    setSelectedExercise(null);
    setEquipmentOverride(null);
    setShowList(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
  };

  const handleOpenNewLog = () => {
    const lastLift = historyForSelected.length > 0 ? historyForSelected[historyForSelected.length - 1] : null;
    setEditingId(null);
    setLogEquipment(activeEquipment || "Barbell");

    setGhostWeight(lastLift?.weight ? toDisplay(lastLift.weight) : "");
    setGhostReps(lastLift?.reps || "");
    setGhostSets(1);

    setLogWeight("");
    setLogReps("");
    setLogSets("");
    setLogRestSec("");
    setLogRestMode("timer");
    setLogNotes("");

    setLogTimestamp(Date.now());
    setLogModalOpen(true);
  };

  const handleEditOpen = (entry: any) => {
    setEditingId(entry._id);
    setLogEquipment(entry.equipmentType || "Barbell");
    setLogWeight(entry.weight > 0 ? toDisplay(entry.weight).toString() : "");
    setLogReps(entry.reps.toString());
    setLogSets(entry.sets.toString());
    const parsedEntryRest = parseRestSeconds(entry.restSeconds ?? entry.restSec);
    setLogRestSec(parsedEntryRest !== null ? String(parsedEntryRest) : "");
    setLogRestMode(entry.restMode === "stopwatch" ? "stopwatch" : "timer");
    setLogNotes(entry.notes || "");
    setLogTimestamp(entry.timestamp);

    setGhostWeight("");
    setGhostReps("");
    setGhostSets("");

    setLogModalOpen(true);
  };

  const handleSaveLogToDB = async () => {
    if (!selectedExercise) return;
    setIsSavingLog(true);
    try {
      const dbMatch = exercises?.find((ex) => ex.name.toLowerCase() === selectedExercise.toLowerCase());

      const finalWeight =
        logWeight !== ""
          ? parseFloat(String(logWeight))
          : parseFloat(String(ghostWeight).replace(/[^\d.-]/g, ""));
      const finalReps =
        logReps !== ""
          ? parseInt(String(logReps), 10)
          : parseInt(String(ghostReps).replace(/[^\d.-]/g, ""), 10);
      const finalSets =
        logSets !== ""
          ? parseInt(String(logSets), 10)
          : parseInt(String(ghostSets).replace(/[^\d.-]/g, ""), 10);

      const parsedRest = parseRestSeconds(logRestSec);
      const restSecondsArg = parsedRest !== null ? parsedRest : undefined;
      const dbWeight = toDB(finalWeight || 0);
      const targetTimestamp = isNaN(new Date(logTimestamp).getTime()) ? Date.now() : new Date(logTimestamp).getTime();

      if (editingId) {
        await updateSetMutation({
          id: editingId as any,
          equipmentType: logEquipment,
          weight: dbWeight,
          reps: finalReps || 0,
          sets: finalSets || 1,
          notes: logNotes || undefined,
          timestamp: targetTimestamp,
          restSeconds: restSecondsArg,
          restMode: restSecondsArg !== undefined ? logRestMode : undefined,
          restInterrupted: restSecondsArg !== undefined ? restSecondsArg >= 600 : undefined,
        });
        setSuccessMsg("Set updated! 🔄");
      } else {
        await logSetMutation({
          exerciseName: selectedExercise,
          category: dbMatch?.category || "Custom",
          equipmentType: logEquipment,
          weight: dbWeight,
          reps: finalReps || 0,
          sets: finalSets || 1,
          notes: logNotes || undefined,
          timestamp: targetTimestamp,
          restSeconds: restSecondsArg,
          restMode: restSecondsArg !== undefined ? logRestMode : undefined,
          restInterrupted: restSecondsArg !== undefined ? restSecondsArg >= 600 : undefined,
        });
        setSuccessMsg("Set logged successfully! 💪");
      }
      setLogModalOpen(false);
      setEditingId(null);
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to save set.");
    } finally {
      setIsSavingLog(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      await deleteSetMutation({ id: deleteConfirmId as any });
      setSuccessMsg("Entry deleted! 🗑️");
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to delete set.");
    } finally {
      setDeleteConfirmId(null);
      setLogModalOpen(false);
      setEditingId(null);
    }
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={enGB}>
      <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 3, md: 5 }, pb: 14, maxWidth: { xs: 480, md: 900 }, mx: "auto" }}>
        <Box sx={{ mb: 2.5 }}>
          <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: "#00d4ff", textTransform: "uppercase", letterSpacing: "0.12em", mb: 0.5 }}>
            Over Time
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 800, lineHeight: 1.1 }}>
            Progress<br />
            <Box component="span" sx={{ color: "#00d4ff" }}>Charts 📈</Box>
          </Typography>
        </Box>

        <Box sx={{ mb: 3 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search logged exercises..."
            inputRef={searchInputRef}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedExercise(null);
              setShowList(true);
            }}
            onFocus={() => setShowList(true)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: "1rem", color: "text.secondary" }} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={handleClearSearch} edge="end">
                    <CloseIcon sx={{ fontSize: "1rem" }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />
          {showList && !selectedExercise && filteredExercises.length > 0 && (
            <Paper sx={{ mt: 0.5, borderRadius: 2, maxHeight: 220, overflowY: "auto", border: "1px solid rgba(255,255,255,0.1)" }}>
              <List dense disablePadding>
                {filteredExercises.map((ex, i) => (
                  <React.Fragment key={ex._id}>
                    {i > 0 && <Divider sx={{ borderColor: "rgba(255,255,255,0.05)" }} />}
                    <ListItemButton
                      onClick={() => handleSelectExercise(ex.name)}
                      sx={{
                        py: 0.75,
                        bgcolor: selectedExercise === ex.name ? "rgba(0,212,255,0.08)" : "transparent",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.05)" },
                      }}
                    >
                      <ListItemText
                        primary={ex.name}
                        secondary={ex.subcategory ?? ex.category}
                        primaryTypographyProps={{ fontSize: "0.88rem", fontWeight: 600 }}
                        secondaryTypographyProps={{ fontSize: "0.7rem" }}
                      />
                    </ListItemButton>
                  </React.Fragment>
                ))}
              </List>
            </Paper>
          )}
        </Box>

        {selectedExercise && (
          <Box sx={{ mb: 2.5, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {availableEquipments.length > 1 && (
                <>
                  <Typography sx={{ fontSize: "0.72rem", color: "text.secondary", mb: 1, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Equipment Types Used
                  </Typography>
                  <ToggleButtonGroup
                    value={activeEquipment}
                    exclusive
                    onChange={(_, v) => v && setEquipmentOverride(v)}
                    size="small"
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 1,
                      "& .MuiToggleButtonGroup-grouped": { border: 0 },
                      "& .MuiToggleButton-root": {
                        fontWeight: 700,
                        fontSize: "0.78rem",
                        borderRadius: "10px !important",
                        border: "1px solid rgba(255,255,255,0.1) !important",
                        px: 1.5,
                        py: 0.75,
                        "&.Mui-selected": { bgcolor: "rgba(0,212,255,0.15)", color: "#00d4ff", borderColor: "rgba(0,212,255,0.4) !important" },
                      },
                    }}
                  >
                    {availableEquipments.map((eq) => (
                      <ToggleButton key={eq} value={eq}>
                        {EQUIPMENT_EMOJIS[eq] ?? "⚡"} {eq}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </>
              )}
            </Box>
            <Button
              variant="contained"
              size="small"
              onClick={handleOpenNewLog}
              sx={{
                fontWeight: 800,
                bgcolor: "#00d4ff",
                color: "#000",
                "&:hover": { bgcolor: "#00b8e6" },
                borderRadius: 2,
                height: 36,
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
              startIcon={<AddTaskIcon />}
            >
              Log Set
            </Button>
          </Box>
        )}

        {selectedExercise && chartData.length > 0 && (
          <Box sx={{ mb: 3 }}>
            {!isBW ? (
              <>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 1.5, mb: 1.5 }}>
                  {[
                    { label: "Current e1RM", value: currentE1RM.toFixed(0), color: "#00d4ff", hi: true },
                    { label: "e4RM", value: e4RM.toFixed(0), color: "#f0f0f0" },
                    { label: "e8RM", value: e8RM.toFixed(0), color: "#f0f0f0" },
                  ].map((s) => (
                    <Paper key={s.label} sx={{ p: 1.5, borderRadius: 3, textAlign: "center", bgcolor: s.hi ? "rgba(0,212,255,0.05)" : undefined, border: s.hi ? "1px solid rgba(0,212,255,0.1)" : undefined }}>
                      <Typography sx={{ fontSize: "1.3rem", fontWeight: 800, color: s.color }}>{s.value}</Typography>
                      <Typography sx={{ fontSize: "0.65rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase" }}>{s.label}</Typography>
                    </Paper>
                  ))}
                </Box>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 1.5, mb: 1.5 }}>
                  <Paper sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase", mb: 0.25 }}>Heaviest Lift</Typography>
                    <Typography sx={{ fontSize: "1.2rem", fontWeight: 800, color: "#ffb800" }}>{heaviestLift > 0 ? `${heaviestLift} ${unit}` : "—"}</Typography>
                  </Paper>
                  <Paper sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase", mb: 0.25 }}>Best Volume</Typography>
                    <Typography sx={{ fontSize: "1.2rem", fontWeight: 800, color: "#00e096" }}>{bestVolume > 0 ? `${bestVolume} ${unit}` : "—"}</Typography>
                  </Paper>
                  <Paper sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase", mb: 0.25 }}>Avg Rest</Typography>
                    <Typography sx={{ fontSize: "1.2rem", fontWeight: 800, color: "#b06aff" }}>{avgRestSec !== null ? formatClockSeconds(avgRestSec) : "—"}</Typography>
                  </Paper>
                </Box>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 1.5 }}>
                  <Paper sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase", mb: 0.25 }}>Last Strength (4-8)</Typography>
                    <Typography sx={{ fontSize: "1.1rem", fontWeight: 700 }}>{lastStrength ? `${lastStrength} ${unit}` : "—"}</Typography>
                  </Paper>
                  <Paper sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase", mb: 0.25 }}>Last Hyper (9+)</Typography>
                    <Typography sx={{ fontSize: "1.1rem", fontWeight: 700 }}>{lastHyper ? `${lastHyper} ${unit}` : "—"}</Typography>
                  </Paper>
                </Box>
              </>
            ) : (
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 1.5 }}>
                {[
                  { label: "Best Set", value: bestMaxReps, color: "#00d4ff", hi: true },
                  { label: "Total Reps", value: bestTotalReps, color: "#00e096", hi: true },
                  { label: "Most Sets", value: mostSets, color: "#ffb800" },
                  { label: "Avg Rest", value: avgRestSec !== null ? formatClockSeconds(avgRestSec) : "—", color: "#b06aff" },
                ].map((s) => (
                  <Paper key={s.label} sx={{ p: 1.5, borderRadius: 3, textAlign: "center" }}>
                    <Typography sx={{ fontSize: "1.2rem", fontWeight: 800, color: s.color }}>{s.value}</Typography>
                    <Typography sx={{ fontSize: "0.62rem", color: "text.secondary", fontWeight: 700, textTransform: "uppercase" }}>{s.label}</Typography>
                  </Paper>
                ))}
              </Box>
            )}
          </Box>
        )}

        {selectedExercise && (
          <Box sx={{ display: "flex", gap: 1, mb: 2.5, flexWrap: "wrap" }}>
            {currentMetricsList.map((m) => (
              <Chip
                key={m.value}
                label={m.label}
                onClick={() => setMetric(m.value)}
                sx={{
                  cursor: "pointer",
                  fontWeight: 700,
                  bgcolor: metric === m.value ? `${m.color}22` : "rgba(255,255,255,0.05)",
                  color: metric === m.value ? m.color : "text.secondary",
                  border: metric === m.value ? `1px solid ${m.color}55` : "1px solid transparent",
                }}
              />
            ))}
          </Box>
        )}

        {selectedExercise && (
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "3fr 2fr" }, gap: { xs: 0, md: 4 }, alignItems: "start" }}>
            <Box>
              {activeSeriesData.length > 1 && (
                <Paper sx={{ p: 2, borderRadius: 3, mb: 3 }}>
                  <Typography sx={{ fontWeight: 700, mb: 2, fontSize: "0.82rem", color: "text.secondary" }}>
                    {selectedMetric.label} Trend
                  </Typography>
                  <ResponsiveContainer width="100%" height={250}>
                    <AreaChart data={activeSeriesData} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                      <defs>
                        <linearGradient id="metricGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={selectedMetric.color} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={selectedMetric.color} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis
                        dataKey="timestamp"
                        type="number"
                        scale="time"
                        domain={["dataMin", "dataMax"]}
                        tickFormatter={(tick) => format(new Date(tick), "MMM d")}
                        tick={{ fill: "#555566", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={30}
                      />
                      <YAxis tick={{ fill: "#555566", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip isBW={isBW} unit={unit} />} />
                      <Area
                        type="monotone"
                        dataKey={metric}
                        name={metric}
                        connectNulls={false}
                        stroke={selectedMetric.color}
                        strokeWidth={2.5}
                        fill="url(#metricGrad)"
                        dot={{ fill: selectedMetric.color, r: 3, strokeWidth: 0 }}
                        activeDot={{ r: 5, strokeWidth: 0 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </Paper>
              )}
              {activeSeriesData.length === 1 && (
                <Paper sx={{ p: 3, borderRadius: 3, textAlign: "center", mb: 3 }}>
                  <Typography sx={{ fontSize: "1.5rem", mb: 1 }}>📍</Typography>
                  <Typography sx={{ color: "text.secondary", fontSize: "0.9rem" }}>
                    {metric === "restSec"
                      ? "One session with rest logged — log more rest times to see a trend."
                      : "One session logged — keep going to see your trend!"}
                  </Typography>
                </Paper>
              )}
              {metric === "restSec" && activeSeriesData.length === 0 && chartData.length > 0 && (
                <Paper sx={{ p: 3, borderRadius: 3, textAlign: "center", mb: 3, bgcolor: "transparent", border: "1px dashed rgba(255,255,255,0.12)" }}>
                  <Typography sx={{ color: "text.secondary", fontSize: "0.88rem" }}>
                    No rest data logged for {selectedExercise} yet.
                  </Typography>
                </Paper>
              )}
            </Box>

            <Box>
              {chartData.length > 0 && (
                <>
                  <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "text.secondary", textTransform: "uppercase", letterSpacing: "0.1em", mb: 1.5 }}>
                    Session History (Tap to Edit)
                  </Typography>
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    {[...chartData].reverse().map((entry, i) => {
                      const entryRest = parseRestSeconds(entry.rawSet.restSeconds ?? entry.rawSet.restSec);
                      return (
                        <Paper
                          key={i}
                          onClick={() => handleEditOpen(entry.rawSet)}
                          sx={{ px: 2, py: 1.5, borderRadius: 3, display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", "&:hover": { bgcolor: "rgba(255,255,255,0.03)" } }}
                        >
                          <Box sx={{ flex: 1, pr: 2 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                              {entry.rawSet.weight > 0
                                ? displayWeight(entry.rawSet.weight)
                                : entry.rawSet.equipmentType === "Bodyweight"
                                  ? "Bodyweight"
                                  : "Unlabeled"}
                              <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>
                                {" "}× {entry.reps} reps × {entry.sets} sets
                              </Box>
                            </Typography>
                            <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>
                              {entry.date}
                              {entryRest !== null
                                ? ` · Rest ${formatClockSeconds(entryRest)}${entry.rawSet.restInterrupted ? " (10m+)" : ""}`
                                : ""}
                            </Typography>
                            {entry.rawSet.notes && (
                              <Typography sx={{ fontSize: "0.7rem", color: "text.secondary", fontStyle: "italic", mt: 0.5 }}>
                                "{entry.rawSet.notes}"
                              </Typography>
                            )}
                          </Box>
                          <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                            {isBW ? (
                              <>
                                <Typography sx={{ fontWeight: 800, fontSize: "0.9rem", color: "#00d4ff" }}>{entry.totalReps}</Typography>
                                <Typography sx={{ fontSize: "0.65rem", color: "text.secondary" }}>Total Reps</Typography>
                              </>
                            ) : (
                              <>
                                <Typography sx={{ fontWeight: 800, fontSize: "0.9rem", color: "#00d4ff" }}>{entry.e1rm > 0 ? entry.e1rm.toFixed(0) : "—"}</Typography>
                                <Typography sx={{ fontSize: "0.65rem", color: "text.secondary" }}>e1RM</Typography>
                              </>
                            )}
                          </Box>
                        </Paper>
                      );
                    })}
                  </Box>
                </>
              )}
            </Box>
          </Box>
        )}

        {!selectedExercise && (
          <Paper sx={{ p: 3, borderRadius: 3, textAlign: "center", mb: 3, bgcolor: "transparent", border: "1px dashed rgba(255,255,255,0.1)" }}>
            <Typography sx={{ fontSize: "1.5rem", mb: 1 }}>🔍</Typography>
            <Typography sx={{ color: "text.secondary", fontSize: "0.9rem" }}>
              Search for a logged exercise above<br />to see your progress dashboard
            </Typography>
          </Paper>
        )}

        <Dialog
          open={logModalOpen}
          onClose={() => {
            setLogModalOpen(false);
            setEditingId(null);
          }}
          PaperProps={{ sx: { bgcolor: "#16171a", borderRadius: 4, border: "1px solid rgba(255,255,255,0.1)", width: "100%", maxWidth: 420 } }}
        >
          <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
            <Typography sx={{ fontWeight: 800, color: "#00d4ff" }}>{editingId ? "Edit Entry ✏️" : "Log Completed Set"}</Typography>
            <IconButton onClick={() => { setLogModalOpen(false); setEditingId(null); }} size="small" sx={{ color: "#8a8a9a" }}>
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>{selectedExercise}</Typography>
            <DateTimePicker
              label="Date & Time"
              value={new Date(logTimestamp)}
              onChange={(v) => v && setLogTimestamp(v.getTime())}
              format="MMM d, yyyy '·' h:mm a"
              slotProps={{ textField: { size: "small", fullWidth: true, sx: { mb: 2 } } }}
            />
            <FormControl fullWidth size="small">
              <InputLabel>Equipment</InputLabel>
              <Select value={logEquipment} onChange={(e) => setLogEquipment(e.target.value)} label="Equipment">
                <MenuItem value="Bodyweight">Bodyweight</MenuItem>
                <MenuItem value="Barbell">Barbell</MenuItem>
                <MenuItem value="Dumbbell">Dumbbell</MenuItem>
                <MenuItem value="Smith">Smith</MenuItem>
                <MenuItem value="Machine/Cable">Machine/Cable</MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </Select>
            </FormControl>
            <Box sx={{ display: "flex", gap: 1, mt: 2 }}>
              <TextField fullWidth type="text" inputMode="decimal" label={`Weight (${unit})`} placeholder={ghostWeight ? `Target: ${ghostWeight}` : ""} value={logWeight} onChange={(e) => setLogWeight(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Reps" placeholder={ghostReps ? `Target: ${ghostReps}` : ""} value={logReps} onChange={(e) => setLogReps(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Sets" placeholder={ghostSets ? `Target: ${ghostSets}` : ""} value={logSets} onChange={(e) => setLogSets(e.target.value)} />
            </Box>
            <Box sx={{ display: "flex", gap: 1, mt: 2 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Rest before set (sec)"
                placeholder="e.g. 120"
                value={logRestSec}
                onChange={(e) => setLogRestSec(e.target.value)}
              />
              <FormControl size="small" sx={{ minWidth: 130 }}>
                <InputLabel>Rest Mode</InputLabel>
                <Select value={logRestMode} onChange={(e) => setLogRestMode(e.target.value as any)} label="Rest Mode">
                  <MenuItem value="timer">Timer</MenuItem>
                  <MenuItem value="stopwatch">Stopwatch</MenuItem>
                </Select>
              </FormControl>
            </Box>
            <TextField fullWidth label="Notes (optional)" size="small" multiline rows={2} value={logNotes} onChange={(e) => setLogNotes(e.target.value)} sx={{ mt: 2 }} />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            {editingId && (
              <Button color="error" onClick={() => setDeleteConfirmId(editingId)} sx={{ fontWeight: 700, mr: "auto" }}>
                Delete
              </Button>
            )}
            <Button fullWidth variant="contained" onClick={handleSaveLogToDB} disabled={isSavingLog} sx={{ bgcolor: "#00d4ff", color: "#000" }}>
              {editingId ? "Update ✅" : "Save Log ✅"}
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog open={!!deleteConfirmId} onClose={() => setDeleteConfirmId(null)}>
          <DialogTitle sx={{ fontWeight: 800 }}>Delete Set?</DialogTitle>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmDelete}>Delete</Button>
          </DialogActions>
        </Dialog>

        <Snackbar open={!!successMsg} autoHideDuration={2000} onClose={() => setSuccessMsg("")}>
          <Alert severity="success">{successMsg}</Alert>
        </Snackbar>
        <Snackbar open={!!errorMsg} autoHideDuration={3000} onClose={() => setErrorMsg("")}>
          <Alert severity="error">{errorMsg}</Alert>
        </Snackbar>
      </Box>
    </LocalizationProvider>
  );
}