// src/pages/Manual.tsx
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Box, Typography, Paper, Button, TextField,
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton,
  Collapse, Chip, Select, MenuItem, InputAdornment,
  FormControlLabel, Switch
} from '@mui/material';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import ConstructionIcon from '@mui/icons-material/Construction';
import DeleteIcon from '@mui/icons-material/Delete';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import SearchIcon from '@mui/icons-material/Search';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { enGB } from 'date-fns/locale';
import { useUnit } from '../context/UnitContext';
import { useNavigate } from 'react-router-dom';
import { LiftingRestClock } from '../components/LiftingRestClock';
import {
  formatClockSeconds,
  INTERRUPTED_THRESHOLD_SEC,
  useLiftingRestClock,
} from '../hooks/useLiftingRestClock';
import { useSetTracker } from '../hooks/useSetTracker';
import { averageRest, finishRest, finishSet, NO_SETS, undoSet } from '../utils/setTracker';
import { rankExercises } from '../utils/exerciseSearch';

interface WorkoutBlockItem {
  name: string;
  equipment?: string;
  notes?: string;
}

interface WorkoutSessionData {
  title: string;
  focus: string;
  mainBlock: WorkoutBlockItem[];
}

const EQUIPMENT_TYPES = [
  { value: 'Barbell', emoji: '🏋️' },
  { value: 'Dumbbell', emoji: '🫳' },
  { value: 'Smith', emoji: '🦾' },
  { value: 'Machine/Cable', emoji: '⚙️' },
  { value: 'Bodyweight', emoji: '🤸' },
  { value: 'Other', emoji: '⚡' },
];

const formatCompactEquipment = (eq: string): string => {
  switch (eq) {
    case 'Barbell':
      return 'BB';
    case 'Dumbbell':
      return 'DB';
    case 'Smith':
      return 'Smith';
    case 'Machine/Cable':
    case 'Machine':
    case 'Cable':
      return 'Mach';
    case 'Bodyweight':
      return 'BW';
    case 'Other':
      return 'Other';
    default:
      return eq;
  }
};

const inferEquipmentFromName = (name: string): string => {
  const lower = name.toLowerCase();
  if (lower.includes('dumbbell') || lower.includes('db')) return 'Dumbbell';
  if (lower.includes('machine') || lower.includes('cable') || lower.includes('pulldown') || lower.includes('pushdown')) return 'Machine/Cable';
  if (lower.includes('smith')) return 'Smith';
  if (lower.includes('bodyweight') || lower.includes('pull-up') || lower.includes('dip') || lower.includes('push-up')) return 'Bodyweight';
  return 'Barbell';
};

const normalizeEquipment = (rawEq?: string, exerciseName?: string): string => {
  if (rawEq) {
    if (rawEq === 'Machine' || rawEq === 'Cable') return 'Machine/Cable';
    const matched = EQUIPMENT_TYPES.find(e => e.value.toLowerCase() === rawEq.trim().toLowerCase());
    if (matched) return matched.value;
    return rawEq.trim();
  }
  return exerciseName ? inferEquipmentFromName(exerciseName) : 'Barbell';
};

const toDayKey = (ts: number): string => {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export default function Manual() {
  const { unit, displayWeight, toDisplay, toDB } = useUnit();
  const navigate = useNavigate();
  const restClock = useLiftingRestClock();
  const setTracker = useSetTracker();
  const [pickedClockExercise, setPickedClockExercise] = useState<string | null>(null);

  const [phase, setPhase] = useState<'SETUP' | 'WORKOUT'>(() => {
    try { return (localStorage.getItem('manual_phase') as any) || 'SETUP'; }
    catch { return 'SETUP'; }
  });

  const [selectedExercisesList, setSelectedExercisesList] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('manual_selected');
      return saved ? JSON.parse(saved) || [] : [];
    } catch { return []; }
  });

  const [setupEquipment, setSetupEquipment] = useState<Record<string, string>>({});
  const [setupSearch, setSetupSearch] = useState('');

  const [workoutData, setWorkoutData] = useState<WorkoutSessionData | null>(() => {
    try {
      const saved = localStorage.getItem('manual_workout');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });

  // Mobile-friendly pointer drag-and-drop state for Active Session rows
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragIndexRef = useRef<number | null>(null);
  const dragOverRef = useRef<number | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');

  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [swapSearch, setSwapSearch] = useState('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addCategory, setAddCategory] = useState('All');
  const [addSubcategory, setAddSubcategory] = useState('All');
  const [addEquipmentMap, setAddEquipmentMap] = useState<Record<string, string>>({});

  const [pendingRemoveSetupName, setPendingRemoveSetupName] = useState<string | null>(null);
  const [pendingRemoveWorkoutIndex, setPendingRemoveWorkoutIndex] = useState<number | null>(null);

  const [completedExercises, setCompletedExercises] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('manual_completed');
      return saved ? JSON.parse(saved) || {} : {};
    } catch { return {}; }
  });

  const [loggedExercises, setLoggedExercises] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('manual_logged');
      return saved ? JSON.parse(saved) || {} : {};
    } catch { return {}; }
  });

  const [expandedCells, setExpandedCells] = useState<Record<string, boolean>>({});
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [activeLoggingExercise, setActiveLoggingExercise] = useState<string>('');

  const [ghostWeight, setGhostWeight] = useState<string | number>('');
  const [ghostReps, setGhostReps] = useState<string | number>('');
  const [ghostSets, setGhostSets] = useState<string | number>('');

  const [logCategory, setLogCategory] = useState('Custom');
  const [logEquipment, setLogEquipment] = useState('Barbell');
  const [logWeight, setLogWeight] = useState<string | number>('');
  const [logReps, setLogReps] = useState<string | number>('');
  const [logSets, setLogSets] = useState<string | number>('');
  const [logRestSec, setLogRestSec] = useState<string>('');
  const [saveRest, setSaveRest] = useState(false);
  const [logNotes, setLogNotes] = useState<string>('');
  const [logTimestamp, setLogTimestamp] = useState<number>(Date.now());
  const [isSavingLog, setIsSavingLog] = useState(false);

  const logSet = useMutation(api.lifts.logSet);
  const exercisesDB = useQuery(api.exercises.getExercises, { category: '' });
  const allLiftsDB = useQuery(api.lifts.getLifts, {}) || [];

  const getLastEquipmentForExercise = (exerciseName: string): string => {
    const target = exerciseName.trim().toLowerCase();
    const matches = allLiftsDB
      .filter(l => String(l?.exerciseName || '').trim().toLowerCase() === target && l?.equipmentType)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (matches.length > 0) {
      return normalizeEquipment(matches[0].equipmentType, exerciseName);
    }
    return inferEquipmentFromName(exerciseName);
  };

  const getMuscleGroupLabel = (exerciseName: string): string | null => {
    if (!Array.isArray(exercisesDB)) return null;
    const match = exercisesDB.find(
      ex => String(ex?.name || '').trim().toLowerCase() === exerciseName.trim().toLowerCase()
    );
    const subcat = String((match as any)?.subcategory || '').trim();
    if (subcat) return subcat;
    const cat = String((match as any)?.category || '').trim();
    if (cat && cat.toLowerCase() !== 'custom') return cat;
    return null;
  };

  useEffect(() => { localStorage.setItem('manual_phase', phase); }, [phase]);
  useEffect(() => { localStorage.setItem('manual_selected', JSON.stringify(selectedExercisesList)); }, [selectedExercisesList]);
  useEffect(() => { localStorage.setItem('manual_completed', JSON.stringify(completedExercises)); }, [completedExercises]);
  useEffect(() => { localStorage.setItem('manual_logged', JSON.stringify(loggedExercises)); }, [loggedExercises]);
  useEffect(() => {
    if (workoutData) localStorage.setItem('manual_workout', JSON.stringify(workoutData));
    else localStorage.removeItem('manual_workout');
  }, [workoutData]);

  useEffect(() => {
    if (!allLiftsDB.length || !selectedExercisesList.length) return;
    setSetupEquipment(prev => {
      let changed = false;
      const next = { ...prev };
      for (const name of selectedExercisesList) {
        if (!next[name]) {
          next[name] = getLastEquipmentForExercise(name);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [allLiftsDB, selectedExercisesList]);

  const categories = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    const cats = exercisesDB.map(ex => String(ex?.category || '')).filter(c => c.trim() !== '');
    return Array.from(new Set(cats)).sort();
  }, [exercisesDB]);

  const subcategories = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    let source = exercisesDB;
    if (activeCategory !== 'All') source = source.filter(ex => String(ex?.category || '') === activeCategory);
    const subcats = source.map(ex => String(ex?.subcategory || '')).filter(c => c.trim() !== '');
    return Array.from(new Set(subcats)).sort();
  }, [exercisesDB, activeCategory]);

  const displayedExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    const byTaxonomy = exercisesDB.filter(ex => {
      const catMatch = activeCategory === 'All' || String(ex?.category || '') === activeCategory;
      const subMatch = activeSubcategory === 'All' || String(ex?.subcategory || '') === activeSubcategory;
      return catMatch && subMatch;
    });
    return rankExercises(byTaxonomy, setupSearch);
  }, [exercisesDB, activeCategory, activeSubcategory, setupSearch]);

  const filteredAddExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    const byTaxonomy = exercisesDB.filter(ex => {
      const catMatch = addCategory === 'All' || String(ex?.category || '') === addCategory;
      const subMatch = addSubcategory === 'All' || String(ex?.subcategory || '') === addSubcategory;
      return catMatch && subMatch;
    });
    return rankExercises(byTaxonomy, addSearch);
  }, [exercisesDB, addCategory, addSubcategory, addSearch]);

  const filteredSwapExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    return rankExercises(exercisesDB, swapSearch, { limit: 15 });
  }, [exercisesDB, swapSearch]);

  const handleToggleExerciseSelection = (name: string) => {
    if (selectedExercisesList.includes(name)) {
      setSelectedExercisesList(prev => prev.filter(e => e !== name));
    } else {
      const eq = getLastEquipmentForExercise(name);
      setSelectedExercisesList(prev => [...prev, name]);
      setSetupEquipment(prev => ({ ...prev, [name]: eq }));
    }
  };

  const confirmRemoveSetupExercise = () => {
    if (pendingRemoveSetupName) {
      setSelectedExercisesList(prev => prev.filter(e => e !== pendingRemoveSetupName));
      setPendingRemoveSetupName(null);
    }
  };

  const confirmRemoveWorkoutExercise = () => {
    if (pendingRemoveWorkoutIndex !== null && workoutData) {
      const updated = [...workoutData.mainBlock];
      updated.splice(pendingRemoveWorkoutIndex, 1);
      setWorkoutData({ ...workoutData, mainBlock: updated });
      setPendingRemoveWorkoutIndex(null);
    }
  };

  const handleStartWorkout = () => {
    if (selectedExercisesList.length === 0) return;

    const mainBlock = selectedExercisesList.map(name => ({
      name,
      equipment: getLastEquipmentForExercise(name) || setupEquipment[name] || inferEquipmentFromName(name),
      notes: ''
    }));

    setWorkoutData({ title: 'Custom Workout', focus: 'General Strength', mainBlock });
    setPhase('WORKOUT');
  };

  const handleAddExerciseConfirm = (newName: string) => {
    if (!workoutData) return;
    const eq = addEquipmentMap[newName] || getLastEquipmentForExercise(newName);

    const newEx: WorkoutBlockItem = {
      name: newName,
      equipment: eq,
      notes: ''
    };
    setWorkoutData({ ...workoutData, mainBlock: [...workoutData.mainBlock, newEx] });
    setIsAddOpen(false);
    setAddSearch('');
  };

  const handleSwapExercise = (newName: string) => {
    if (!workoutData || swapTargetIndex === null) return;
    const nextBlock = [...workoutData.mainBlock];
    const eq = getLastEquipmentForExercise(newName);

    nextBlock[swapTargetIndex] = {
      ...nextBlock[swapTargetIndex],
      name: newName,
      equipment: eq,
    };

    setWorkoutData({ ...workoutData, mainBlock: nextBlock });
    setSwapTargetIndex(null);
    setSwapSearch('');
  };

  const updateEquipment = (index: number, eq: string) => {
    if (!workoutData) return;
    const updated = [...workoutData.mainBlock];
    updated[index] = { ...updated[index], equipment: eq };
    setWorkoutData({ ...workoutData, mainBlock: updated });
  };

  const finishPointerDrag = () => {
    const fromIdx = dragIndexRef.current;
    const toIdx = dragOverRef.current;

    dragIndexRef.current = null;
    dragOverRef.current = null;
    setDraggingIndex(null);
    setDragOverIndex(null);

    if (
      fromIdx === null ||
      toIdx === null ||
      fromIdx === toIdx ||
      !workoutData
    ) {
      return;
    }

    const next = [...workoutData.mainBlock];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setWorkoutData({ ...workoutData, mainBlock: next });
  };

  const handleDragHandlePointerDown = (e: React.PointerEvent, index: number) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragIndexRef.current = index;
    dragOverRef.current = index;
    setDraggingIndex(index);
    setDragOverIndex(index);
  };

  const handleDragHandlePointerMove = (e: React.PointerEvent) => {
    if (dragIndexRef.current === null) return;
    const y = e.clientY;
    let targetIdx = dragOverRef.current ?? dragIndexRef.current;

    for (let i = 0; i < rowRefs.current.length; i++) {
      const el = rowRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        targetIdx = i;
        break;
      }
    }

    if (targetIdx !== dragOverRef.current) {
      dragOverRef.current = targetIdx;
      setDragOverIndex(targetIdx);
    }
  };

  const handleDragHandlePointerUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    finishPointerDrag();
  };

  const clearSession = () => {
    setWorkoutData(null);
    setCompletedExercises({});
    setLoggedExercises({});
    setExpandedCells({});
    setSelectedExercisesList([]);
    setSetupEquipment({});
    restClock.reset();
    setTracker.clear();
    setPhase('SETUP');
  };

  const toggleCellExpand = (exerciseName: string) => {
    setExpandedCells(prev => ({ ...prev, [exerciseName]: !prev[exerciseName] }));
  };

  const handleToggleCheck = (e: React.MouseEvent, exerciseName: string, equipment: string, isDone: boolean) => {
    e.stopPropagation();
    e.preventDefault();
    if (!isDone) {
      openLogger(exerciseName, equipment);
    } else {
      setCompletedExercises(prev => ({ ...prev, [exerciseName]: false }));
    }
  };

  const openLogger = (exerciseName: string, equipment: string) => {
    const resolvedEq = equipment || getLastEquipmentForExercise(exerciseName);
    setActiveLoggingExercise(exerciseName);
    setLogTimestamp(Date.now());
    const dbMatch = exercisesDB?.find(
      ex => String(ex?.name || '').trim().toLowerCase() === exerciseName.trim().toLowerCase()
    );
    const lastLift = allLiftsDB
      .filter(
        l =>
          String(l?.exerciseName || '').trim().toLowerCase() === exerciseName.trim().toLowerCase() &&
          normalizeEquipment(l.equipmentType, exerciseName) === resolvedEq
      )
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];

    setLogCategory(dbMatch?.category || 'Custom');
    setLogEquipment(resolvedEq);

    setGhostWeight(lastLift?.weight > 0 ? toDisplay(lastLift.weight) : '');
    setGhostReps(lastLift?.reps || '');
    setGhostSets(lastLift?.sets ? String(lastLift.sets) : '');

    setLogWeight('');
    setLogReps('');
    // Sets counted with the rest clock are filled in. Rest is offered, but only saved if asked for.
    // Logging in the middle of a timed set finishes that set, so it counts too.
    const counted = setTracker.get(exerciseName);
    const tracked = restClock.inSet && exerciseName === clockExercise ? finishSet(counted) : counted;
    setLogSets(tracked.sets > 0 ? String(tracked.sets) : '');
    setLogRestSec(String(averageRest(tracked) ?? ''));
    setSaveRest(false);
    setLogNotes('');

    setLogModalOpen(true);
  };

  // The clock follows the exercise the user picked, or else the first one still to do.
  const openExercises = (workoutData?.mainBlock ?? [])
    .map(ex => ex.name)
    .filter(name => !completedExercises[name]);
  const clockExercise =
    pickedClockExercise && openExercises.includes(pickedClockExercise)
      ? pickedClockExercise
      : openExercises[0] ?? null;
  const clockTracked = clockExercise ? setTracker.get(clockExercise) : NO_SETS;

  const handleClockSetDone = () => {
    if (!clockExercise) return;
    setTracker.update(clockExercise, finishSet);
    restClock.startRest(clockTracked.sets);
  };

  const handleClockStartSet = () => {
    if (!clockExercise) return;
    const rested = restClock.elapsedSec;
    setTracker.update(clockExercise, tracked => finishRest(tracked, rested));
    restClock.startSet();
  };

  const handleClockUndoSet = () => {
    if (!clockExercise) return;
    setTracker.update(clockExercise, undoSet);
    restClock.reset();
  };

  const handleClockResetExercise = () => {
    if (!clockExercise) return;
    setTracker.clear(clockExercise);
    restClock.reset();
  };

  const handleClockLogExercise = () => {
    const ex = workoutData?.mainBlock.find(item => item.name === clockExercise);
    if (ex) openLogger(ex.name, ex.equipment || getLastEquipmentForExercise(ex.name));
  };

  const handleSaveLogToDB = async () => {
    setIsSavingLog(true);
    try {
      const finalWeight =
        String(logWeight).trim() !== ''
          ? parseFloat(String(logWeight))
          : String(ghostWeight).trim() !== ''
            ? parseFloat(String(ghostWeight).replace(/[^\d.-]/g, ''))
            : 0;
      const finalReps =
        String(logReps).trim() !== ''
          ? parseInt(String(logReps), 10)
          : String(ghostReps).trim() !== ''
            ? parseInt(String(ghostReps).replace(/[^\d.-]/g, ''), 10)
            : 0;
      const finalSets =
        String(logSets).trim() !== ''
          ? parseInt(String(logSets), 10)
          : String(ghostSets).trim() !== ''
            ? parseInt(String(ghostSets).replace(/[^\d.-]/g, ''), 10)
            : 1;

      const restSeconds = saveRest ? parseInt(logRestSec, 10) || undefined : undefined;
      const restMode = restClock.mode === 'stopwatch' ? 'stopwatch' : 'timer';

      await logSet({
        exerciseName: activeLoggingExercise,
        category: logCategory,
        equipmentType: logEquipment,
        weight: toDB(finalWeight || 0),
        reps: finalReps || 0,
        sets: finalSets || 1,
        notes: logNotes || undefined,
        timestamp: logTimestamp,
        ...(restSeconds !== undefined && {
          restSeconds,
          restMode,
          restTargetSeconds: restMode === 'timer' ? restClock.targetSeconds : undefined,
          restInterrupted: restSeconds >= INTERRUPTED_THRESHOLD_SEC,
        }),
      });

      setLoggedExercises(prev => ({ ...prev, [activeLoggingExercise]: true }));
      setCompletedExercises(prev => ({ ...prev, [activeLoggingExercise]: true }));
      setTracker.clear(activeLoggingExercise);
      if (restClock.inSet && activeLoggingExercise === clockExercise) restClock.reset();
      setLogModalOpen(false);
    } finally {
      setIsSavingLog(false);
    }
  };

  const getWorkoutContextForLift = (lift: any, exerciseName: string, equipment: string) => {
    const dayKey = toDayKey(lift.timestamp || Date.now());
    const dayLifts = [...allLiftsDB]
      .filter(l => toDayKey(l.timestamp || Date.now()) === dayKey)
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    const sessionExercises: Array<{
      exerciseName: string;
      equipment: string;
      muscleGroup: string | null;
      firstTimestamp: number;
    }> = [];

    for (const entry of dayLifts) {
      const entryName = String(entry?.exerciseName || '').trim();
      const entryEq = normalizeEquipment(entry?.equipmentType, entryName);
      const exists = sessionExercises.some(
        item =>
          item.exerciseName.toLowerCase() === entryName.toLowerCase() &&
          item.equipment === entryEq
      );
      if (!exists) {
        sessionExercises.push({
          exerciseName: entryName,
          equipment: entryEq,
          muscleGroup: getMuscleGroupLabel(entryName),
          firstTimestamp: entry.timestamp || 0,
        });
      }
    }

    const exerciseIndex = sessionExercises.findIndex(
      item =>
        item.exerciseName.toLowerCase() === exerciseName.trim().toLowerCase() &&
        item.equipment === equipment
    );
    const exerciseNumberInWorkout = exerciseIndex >= 0 ? exerciseIndex + 1 : null;

    const currentMuscleGroup = getMuscleGroupLabel(exerciseName);
    let muscleGroupOrderInWorkout: number | null = null;
    if (currentMuscleGroup && exerciseIndex >= 0) {
      const sameMuscleEarlierOrEqual = sessionExercises
        .slice(0, exerciseIndex + 1)
        .filter(
          item => item.muscleGroup && item.muscleGroup.toLowerCase() === currentMuscleGroup.toLowerCase()
        );
      muscleGroupOrderInWorkout = sameMuscleEarlierOrEqual.length > 0 ? sameMuscleEarlierOrEqual.length : null;
    }

    const sameExerciseDayLifts = dayLifts.filter(
      l =>
        String(l?.exerciseName || '').trim().toLowerCase() === exerciseName.trim().toLowerCase() &&
        normalizeEquipment(l?.equipmentType, exerciseName) === equipment
    );
    const totalDaySets = sameExerciseDayLifts.reduce((sum, l) => sum + (Number(l?.sets) || 1), 0);
    const dayLogCount = sameExerciseDayLifts.length;

    return {
      setsInEntry: Number(lift?.sets) || 1,
      totalDaySets,
      dayLogCount,
      exerciseNumberInWorkout,
      muscleGroupOrderInWorkout,
      muscleGroupLabel: currentMuscleGroup,
    };
  };

  const renderLiftHistory = (exerciseName: string, equipment: string, recentE1RM_Display?: number) => {
    const history = allLiftsDB
      .filter(
        l =>
          String(l?.exerciseName || '').trim().toLowerCase() === exerciseName.trim().toLowerCase() &&
          normalizeEquipment(l?.equipmentType, exerciseName) === equipment
      )
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 3);

    const navToProgress = (e: React.MouseEvent) => {
      e.stopPropagation();
      localStorage.setItem('progress_exercise', exerciseName);
      localStorage.setItem('progress_equipment', equipment);
      navigate('/progress');
    };

    const e4RM = recentE1RM_Display ? recentE1RM_Display * (33 / 36) : 0;
    const e8RM = recentE1RM_Display ? recentE1RM_Display * (29 / 36) : 0;

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {recentE1RM_Display && recentE1RM_Display > 0 ? (
          <Box
            sx={{
              p: 2,
              mt: 1,
              bgcolor: 'rgba(0,0,0,0.28)',
              borderRadius: 1,
              display: 'flex',
              justifyContent: 'center',
              gap: 2,
              border: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <Box sx={{ flex: 1, textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', pr: 2 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: '#00d4ff' }}>
                {Math.round(e4RM)} {unit}
              </Typography>
              <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Target (4 Reps)
              </Typography>
            </Box>
            <Box sx={{ flex: 1, textAlign: 'center' }}>
              <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: '#d2a8ff' }}>
                {Math.round(e8RM)} {unit}
              </Typography>
              <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Target (8 Reps)
              </Typography>
            </Box>
          </Box>
        ) : (
          <Box sx={{ p: 1.5, mt: 1, bgcolor: 'rgba(0,0,0,0.18)', borderRadius: 1, textAlign: 'center' }}>
            <Typography sx={{ fontStyle: 'italic', color: 'text.secondary', fontSize: '0.8rem' }}>
              Set baseline lift to generate targets.
            </Typography>
          </Box>
        )}

        <Box sx={{ bgcolor: 'rgba(0,0,0,0.18)', borderRadius: 1, p: 1.5 }}>
          {history.length > 0 ? (
            history.map((lift, i) => {
              const ctx = getWorkoutContextForLift(lift, exerciseName, equipment);
              const weightText =
                lift.weight > 0
                  ? displayWeight(lift.weight)
                  : lift.equipmentType === 'Bodyweight'
                    ? 'BW'
                    : 'Unlabeled';

              const sideNoteParts: string[] = [];
              if (ctx.exerciseNumberInWorkout) {
                sideNoteParts.push(`ex #${ctx.exerciseNumberInWorkout} in workout`);
              }
              if (ctx.muscleGroupOrderInWorkout && ctx.muscleGroupLabel) {
                sideNoteParts.push(`#${ctx.muscleGroupOrderInWorkout} ${ctx.muscleGroupLabel}`);
              }
              if (ctx.dayLogCount > 1) {
                sideNoteParts.push(`${ctx.totalDaySets} sets that day`);
              }
              if (typeof lift.restSeconds === 'number' && lift.restSeconds > 0) {
                sideNoteParts.push(`Rest ${formatClockSeconds(lift.restSeconds)}${lift.restInterrupted ? ' (10m+)' : ''}`);
              }

              return (
                <Box
                  key={i}
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    py: 0.55,
                    borderBottom: i < history.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1.5 }}>
                    <Typography variant="body2" sx={{ color: i === 0 ? '#00e096' : '#8a8a9a' }}>
                      {weightText} × {lift.reps} reps × {ctx.setsInEntry} {ctx.setsInEntry === 1 ? 'set' : 'sets'}
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#555566', flexShrink: 0 }}>
                      {new Date(lift.timestamp).toLocaleDateString()}
                    </Typography>
                  </Box>

                  {sideNoteParts.length > 0 && (
                    <Typography variant="body2" sx={{ color: '#555566', mt: 0.15 }}>
                      {sideNoteParts.join(' · ')}
                    </Typography>
                  )}

                  {lift.notes && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontStyle: 'italic', mt: 0.25 }}>
                      "{lift.notes}"
                    </Typography>
                  )}
                </Box>
              );
            })
          ) : (
            <Typography variant="body2" sx={{ color: '#8a8a9a', fontStyle: 'italic', textAlign: 'center', py: 1 }}>
              No history found for {equipment}.
            </Typography>
          )}
          <Button
            fullWidth
            size="small"
            onClick={navToProgress}
            sx={{ mt: 1.5, color: '#00e096', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', pt: 1, borderRadius: 3 }}
          >
            Full Progress Chart 📈
          </Button>
        </Box>
      </Box>
    );
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={enGB}>
      <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 3, md: 5 }, pb: phase === 'WORKOUT' ? 12 : 10, maxWidth: { xs: 480, md: 900 }, mx: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Box>
            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#00e096', textTransform: 'uppercase', mb: 0.5 }}>
              Workout Builder
            </Typography>
            <Typography variant="h3" sx={{ fontWeight: 800, lineHeight: 1.1, display: 'flex', alignItems: 'center', gap: 1 }}>
              Builder <ConstructionIcon sx={{ color: '#00e096', fontSize: '2rem' }} />
            </Typography>
          </Box>
          {phase === 'WORKOUT' && (
            <Button size="small" color="error" onClick={clearSession} sx={{ borderRadius: 3 }}>
              End Session
            </Button>
          )}
        </Box>

        {phase === 'SETUP' && (
          <Paper sx={{ p: 3, borderRadius: 1.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search exercise library..."
              value={setupSearch}
              onChange={e => setSetupSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: '#00e096', fontSize: '1.2rem' }} />
                  </InputAdornment>
                ),
              }}
            />

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip
                label="All Patterns"
                onClick={() => { setActiveCategory('All'); setActiveSubcategory('All'); }}
                sx={{ fontWeight: 700, bgcolor: activeCategory === 'All' ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }}
              />
              {categories.map(cat => (
                <Chip
                  key={cat}
                  label={cat}
                  onClick={() => { setActiveCategory(cat); setActiveSubcategory('All'); }}
                  sx={{ fontWeight: 700, bgcolor: activeCategory === cat ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }}
                />
              ))}
            </Box>

            {subcategories.length > 0 && (
              <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1 }}>
                <Chip
                  size="small"
                  label="All Muscles"
                  onClick={() => setActiveSubcategory('All')}
                  sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === 'All' ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }}
                />
                {subcategories.map(sub => (
                  <Chip
                    key={sub}
                    size="small"
                    label={sub}
                    onClick={() => setActiveSubcategory(sub)}
                    sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === sub ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }}
                  />
                ))}
              </Box>
            )}

            <Box sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography sx={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Select Exercises
                </Typography>
                {selectedExercisesList.length > 0 && (
                  <Typography sx={{ fontSize: '0.72rem', color: '#00e096', fontWeight: 700 }}>
                    {selectedExercisesList.length} selected
                  </Typography>
                )}
              </Box>

              <Box sx={{ maxHeight: 380, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 1 }}>
                {displayedExercises.map((ex, idx) => {
                  const safeName = String(ex?.name || 'Unnamed Exercise');
                  const isSelected = selectedExercisesList.includes(safeName);
                  const currentEq = setupEquipment[safeName] || getLastEquipmentForExercise(safeName);

                  return (
                    <Box
                      key={ex?._id || idx}
                      onClick={() => handleToggleExerciseSelection(safeName)}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                        px: 1.75,
                        py: 1.35,
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        cursor: 'pointer',
                        bgcolor: isSelected ? 'rgba(0,224,150,0.05)' : 'transparent',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 1, minWidth: 0 }}>
                        <IconButton size="small" sx={{ color: isSelected ? '#00e096' : 'rgba(255,255,255,0.3)', p: 0, flexShrink: 0 }}>
                          {isSelected ? <CheckBoxIcon /> : <CheckBoxOutlineBlankIcon />}
                        </IconButton>
                        <Typography sx={{ fontWeight: isSelected ? 700 : 500, lineHeight: 1.3, wordBreak: 'break-word' }}>
                          {safeName}
                        </Typography>
                      </Box>

                      {isSelected && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 'auto', flexShrink: 0 }}>
                          <Select
                            size="small"
                            value={currentEq}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setSetupEquipment(prev => ({ ...prev, [safeName]: e.target.value }))}
                            sx={{ height: 30, fontSize: '0.75rem', borderRadius: 3, minWidth: 124, bgcolor: 'rgba(255,255,255,0.08)', '& fieldset': { border: 'none' } }}
                          >
                            {EQUIPMENT_TYPES.map(eq => (
                              <MenuItem key={eq.value} value={eq.value} sx={{ fontSize: '0.8rem' }}>
                                {eq.emoji} {eq.value}
                              </MenuItem>
                            ))}
                          </Select>
                          <IconButton
                            size="small"
                            onClick={(e) => { e.stopPropagation(); setPendingRemoveSetupName(safeName); }}
                            sx={{ color: '#ff4d6d', opacity: 0.75, '&:hover': { opacity: 1 } }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      )}
                    </Box>
                  );
                })}
              </Box>
            </Box>

            <Button
              fullWidth
              variant="contained"
              size="large"
              onClick={handleStartWorkout}
              disabled={selectedExercisesList.length === 0}
              sx={{ py: 1.8, bgcolor: '#00e096', color: '#000', fontWeight: 800, borderRadius: 3 }}
            >
              Start Workout 💪
            </Button>
          </Paper>
        )}

        {phase === 'WORKOUT' && workoutData && (
          <>
            <LiftingRestClock
              clock={restClock}
              exercise={clockExercise}
              exercises={openExercises}
              tracked={clockTracked}
              onSelectExercise={setPickedClockExercise}
              onSetDone={handleClockSetDone}
              onStartSet={handleClockStartSet}
              onUndoSet={handleClockUndoSet}
              onResetExercise={handleClockResetExercise}
              onLogExercise={handleClockLogExercise}
            />

            <Box sx={{ display: 'flex', flexDirection: 'column', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 1, overflow: 'hidden' }}>
              <Box
                sx={{
                  px: 2,
                  py: 1.25,
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                  bgcolor: 'rgba(255,255,255,0.02)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                }}
              >
                <Typography variant="h6" sx={{ fontWeight: 800, color: '#00e096' }}>
                  Active Session
                </Typography>
                <Typography variant="caption" sx={{ color: '#8a8a9a', fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {Object.values(completedExercises).filter(Boolean).length}/{workoutData.mainBlock.length} done
                </Typography>
              </Box>

              {workoutData.mainBlock?.map((ex, idx) => {
                const eq = ex.equipment || getLastEquipmentForExercise(ex.name);
                const compactEq = formatCompactEquipment(eq);
                const isDone = !!completedExercises[ex.name];
                const trackedSets = setTracker.get(ex.name).sets;
                const isDragging = draggingIndex === idx;
                const isDragTarget = draggingIndex !== null && dragOverIndex === idx && draggingIndex !== idx;

                const eqLifts = allLiftsDB.filter(
                  l =>
                    String(l?.exerciseName || '').trim().toLowerCase() === ex.name.trim().toLowerCase() &&
                    normalizeEquipment(l?.equipmentType, ex.name) === eq
                );
                const recentEqLift = eqLifts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
                const computedE1RM = recentEqLift
                  ? recentEqLift.e1rm
                    ? recentEqLift.e1rm
                    : recentEqLift.reps <= 1
                      ? recentEqLift.weight
                      : recentEqLift.weight * (1 + recentEqLift.reps / 30)
                  : 0;
                const recentE1RM_Display = computedE1RM > 0 ? Number(toDisplay(computedE1RM)) : 0;

                const lastSummary = recentEqLift
                  ? `${recentEqLift.weight > 0 ? displayWeight(recentEqLift.weight) : 'BW'} × ${recentEqLift.reps}`
                  : null;

                return (
                  <Box
                    key={ex.name + idx}
                    ref={(el: HTMLDivElement | null) => {
                      rowRefs.current[idx] = el;
                    }}
                    onClick={() => toggleCellExpand(ex.name)}
                    sx={{
                      px: 1.5,
                      py: 1.5,
                      cursor: 'pointer',
                      borderBottom: '1px solid rgba(255,255,255,0.07)',
                      borderTop: isDragTarget ? '2px solid #00d4ff' : undefined,
                      bgcolor: isDragging
                        ? 'rgba(0, 212, 255, 0.12)'
                        : isDone
                          ? 'rgba(0, 224, 150, 0.04)'
                          : 'transparent',
                      opacity: isDone ? 0.72 : 1,
                      transform: isDragging ? 'scale(1.01)' : 'none',
                      transition: 'background-color 0.15s ease, transform 0.12s ease',
                      '&:hover': { bgcolor: 'rgba(255,255,255,0.025)' },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, flex: 1 }}>
                        <Box
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => handleDragHandlePointerDown(e, idx)}
                          onPointerMove={handleDragHandlePointerMove}
                          onPointerUp={handleDragHandlePointerUp}
                          onPointerCancel={handleDragHandlePointerUp}
                          aria-label={`Reorder ${ex.name}`}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            p: 0.5,
                            borderRadius: 1,
                            color: isDragging ? '#00d4ff' : 'rgba(255,255,255,0.35)',
                            touchAction: 'none',
                            cursor: 'grab',
                            flexShrink: 0,
                            '&:active': { cursor: 'grabbing', color: '#00d4ff' },
                          }}
                        >
                          <DragIndicatorIcon fontSize="small" />
                        </Box>

                        <IconButton
                          onClick={(e) => handleToggleCheck(e, ex.name, eq, isDone)}
                          sx={{ color: isDone ? '#00e096' : 'rgba(255,255,255,0.4)', p: 0.5, flexShrink: 0 }}
                        >
                          {isDone ? <CheckBoxIcon sx={{ fontSize: '1.55rem' }} /> : <CheckBoxOutlineBlankIcon sx={{ fontSize: '1.55rem' }} />}
                        </IconButton>

                        <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
                            <Typography
                              sx={{
                                fontWeight: 700,
                                lineHeight: 1.25,
                                textDecoration: isDone ? 'line-through' : 'none',
                                wordBreak: 'break-word',
                              }}
                            >
                              {ex.name}
                            </Typography>
                            {loggedExercises[ex.name] && (
                              <Typography
                                component="span"
                                variant="caption"
                                sx={{ color: '#00e096', fontWeight: 700, whiteSpace: 'nowrap' }}
                              >
                                · Logged
                              </Typography>
                            )}
                          </Box>

                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25, minWidth: 0 }}>
                            <Typography variant="caption" sx={{ color: '#8a8a9a', whiteSpace: 'nowrap', flexShrink: 0 }}>
                              {compactEq}
                            </Typography>
                            {trackedSets > 0 && (
                              <Typography variant="caption" sx={{ color: '#00d4ff', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                · {trackedSets} {trackedSets === 1 ? 'set' : 'sets'} done
                              </Typography>
                            )}
                            {lastSummary && (
                              <Typography
                                variant="caption"
                                sx={{ color: '#6b6b7d', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}
                              >
                                · Last: {lastSummary}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </Box>

                      <Box
                        onClick={(e) => e.stopPropagation()}
                        sx={{ display: 'flex', alignItems: 'center', gap: 0.15, ml: 'auto', flexShrink: 0 }}
                      >
                        <IconButton
                          size="small"
                          onClick={() => setSwapTargetIndex(idx)}
                          sx={{ width: 32, height: 32, color: 'rgba(255,255,255,0.58)' }}
                        >
                          <SwapHorizIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => setPendingRemoveWorkoutIndex(idx)}
                          sx={{ width: 32, height: 32, color: '#ff4d6d', opacity: 0.75, '&:hover': { opacity: 1 } }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Box>

                    <Collapse in={expandedCells[ex.name]}>
                      <Box sx={{ pl: { xs: 0.5, sm: 4.5 }, pr: 0.5, pb: 0.5, pt: 1 }}>
                        {!isDone && ex.name !== clockExercise && (
                          <Button
                            fullWidth size="small" variant="outlined"
                            onClick={(e) => { e.stopPropagation(); setPickedClockExercise(ex.name); }}
                          >
                            Count sets with the rest clock
                          </Button>
                        )}
                        {renderLiftHistory(ex.name, eq, recentE1RM_Display)}
                        <Box
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 1.5,
                            mt: 2,
                            mb: 0.5,
                            p: 1.5,
                            bgcolor: 'rgba(0,0,0,0.18)',
                            borderRadius: 1,
                          }}
                        >
                          <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                            Equipment Type
                          </Typography>
                          <Select
                            size="small"
                            value={eq}
                            onChange={(e) => updateEquipment(idx, e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            sx={{ height: 30, fontSize: '0.8rem', borderRadius: 3, bgcolor: 'rgba(255,255,255,0.05)', '& fieldset': { border: 'none' } }}
                          >
                            {EQUIPMENT_TYPES.map(type => (
                              <MenuItem key={type.value} value={type.value} sx={{ fontSize: '0.8rem' }}>
                                {type.emoji} {type.value}
                              </MenuItem>
                            ))}
                          </Select>
                        </Box>
                      </Box>
                    </Collapse>
                  </Box>
                );
              })}

              <Box sx={{ p: 1.5, bgcolor: 'rgba(255,255,255,0.01)' }}>
                <Button
                  fullWidth
                  size="small"
                  variant="outlined"
                  onClick={() => setIsAddOpen(true)}
                  sx={{ borderRadius: 3, py: 0.9, color: '#00e096', borderColor: 'rgba(0, 224, 150, 0.5)' }}
                >
                  + Add Exercise
                </Button>
              </Box>
            </Box>
          </>
        )}

        {/* ADD EXERCISE DIALOG */}
        <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle sx={{ fontWeight: 800 }}>Add Exercise to Session</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search exercises..."
              value={addSearch}
              onChange={e => setAddSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: '#00e096' }} /></InputAdornment> }}
            />
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip
                size="small"
                label="All Patterns"
                onClick={() => { setAddCategory('All'); setAddSubcategory('All'); }}
                sx={{ fontWeight: 700, bgcolor: addCategory === 'All' ? 'rgba(0,224,150,0.2)' : 'transparent' }}
              />
              {categories.map(c => (
                <Chip
                  key={c}
                  size="small"
                  label={c}
                  onClick={() => { setAddCategory(c); setAddSubcategory('All'); }}
                  sx={{ fontWeight: 700, bgcolor: addCategory === c ? 'rgba(0,224,150,0.2)' : 'transparent' }}
                />
              ))}
            </Box>
            {subcategories.length > 0 && (
              <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto' }}>
                <Chip
                  size="small"
                  label="All Muscles"
                  onClick={() => setAddSubcategory('All')}
                  sx={{ fontWeight: 600, bgcolor: addSubcategory === 'All' ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }}
                />
                {subcategories.map(sub => (
                  <Chip
                    key={sub}
                    size="small"
                    label={sub}
                    onClick={() => setAddSubcategory(sub)}
                    sx={{ fontWeight: 600, bgcolor: addSubcategory === sub ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }}
                  />
                ))}
              </Box>
            )}
            <Box sx={{ maxHeight: 280, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 1 }}>
              {filteredAddExercises.map(ex => {
                const safeName = String(ex.name);
                const resolvedEq = addEquipmentMap[safeName] || getLastEquipmentForExercise(safeName);
                return (
                  <Box
                    key={ex._id}
                    onClick={() => handleAddExerciseConfirm(safeName)}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                      px: 1.5,
                      py: 1.25,
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                    }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: '0.9rem', wordBreak: 'break-word' }}>
                        {safeName}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {ex.category}
                      </Typography>
                    </Box>
                    <Select
                      size="small"
                      value={resolvedEq}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setAddEquipmentMap(prev => ({ ...prev, [safeName]: e.target.value }))}
                      sx={{ height: 28, fontSize: '0.75rem', borderRadius: 3, minWidth: 124, bgcolor: 'rgba(255,255,255,0.06)', '& fieldset': { border: 'none' } }}
                    >
                      {EQUIPMENT_TYPES.map(eq => (
                        <MenuItem key={eq.value} value={eq.value} sx={{ fontSize: '0.8rem' }}>
                          {eq.emoji} {eq.value}
                        </MenuItem>
                      ))}
                    </Select>
                  </Box>
                );
              })}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setIsAddOpen(false)} sx={{ borderRadius: 3 }}>Cancel</Button>
          </DialogActions>
        </Dialog>

        {/* SWAP DIALOG */}
        <Dialog open={swapTargetIndex !== null} onClose={() => setSwapTargetIndex(null)} fullWidth maxWidth="xs">
          <DialogTitle sx={{ fontWeight: 800 }}>Swap Exercise</DialogTitle>
          <DialogContent>
            <TextField fullWidth size="small" placeholder="Search..." value={swapSearch} onChange={e => setSwapSearch(e.target.value)} sx={{ my: 1.5 }} />
            <Box sx={{ maxHeight: 280, overflowY: 'auto' }}>
              {filteredSwapExercises.map(ex => {
                const safeName = String(ex.name);
                const lastEq = getLastEquipmentForExercise(safeName);
                return (
                  <MenuItem key={safeName} onClick={() => handleSwapExercise(safeName)} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontWeight: 600 }}>{safeName}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>{lastEq}</Typography>
                  </MenuItem>
                );
              })}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setSwapTargetIndex(null)} sx={{ borderRadius: 3 }}>Cancel</Button>
          </DialogActions>
        </Dialog>

        {/* CONFIRM REMOVE SETUP DIALOG */}
        <Dialog open={!!pendingRemoveSetupName} onClose={() => setPendingRemoveSetupName(null)} maxWidth="xs">
          <DialogTitle sx={{ fontWeight: 800, color: '#ff4d6d' }}>Remove Exercise?</DialogTitle>
          <DialogContent>
            <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>
              Remove <strong>{pendingRemoveSetupName}</strong> from this workout setup?
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setPendingRemoveSetupName(null)} sx={{ borderRadius: 3 }}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmRemoveSetupExercise} sx={{ borderRadius: 3 }}>Remove</Button>
          </DialogActions>
        </Dialog>

        {/* CONFIRM REMOVE WORKOUT DIALOG */}
        <Dialog open={pendingRemoveWorkoutIndex !== null} onClose={() => setPendingRemoveWorkoutIndex(null)} maxWidth="xs">
          <DialogTitle sx={{ fontWeight: 800, color: '#ff4d6d' }}>Remove Exercise?</DialogTitle>
          <DialogContent>
            <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>
              Remove this exercise block from your active workout session?
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setPendingRemoveWorkoutIndex(null)} sx={{ borderRadius: 3 }}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmRemoveWorkoutExercise} sx={{ borderRadius: 3 }}>Remove</Button>
          </DialogActions>
        </Dialog>

        {/* LOG SET MODAL */}
        <Dialog open={logModalOpen} onClose={() => setLogModalOpen(false)}>
          <DialogTitle sx={{ fontWeight: 800, color: '#00d4ff' }}>Log Set</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Typography variant="h5" sx={{ fontWeight: 900 }}>{activeLoggingExercise}</Typography>
            <DateTimePicker
              label="Time"
              value={new Date(logTimestamp)}
              onChange={(v) => v && setLogTimestamp(v.getTime())}
              slotProps={{ textField: { size: 'small', fullWidth: true } }}
            />
            <Select size="small" value={logEquipment} onChange={(e) => setLogEquipment(e.target.value)} sx={{ borderRadius: 3 }}>
              {EQUIPMENT_TYPES.map(eq => (
                <MenuItem key={eq.value} value={eq.value}>
                  {eq.emoji} {eq.value}
                </MenuItem>
              ))}
            </Select>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                fullWidth
                type="text"
                inputMode="decimal"
                label={`Weight (${unit})`}
                placeholder={ghostWeight ? `Prev: ${ghostWeight}` : ''}
                value={logWeight}
                onChange={e => setLogWeight(e.target.value)}
              />
              <TextField
                fullWidth
                type="text"
                inputMode="numeric"
                label="Reps"
                placeholder={ghostReps ? `Prev: ${ghostReps}` : ''}
                value={logReps}
                onChange={e => setLogReps(e.target.value)}
              />
              <TextField
                fullWidth
                type="text"
                inputMode="numeric"
                label="Sets"
                placeholder={ghostSets ? `Prev: ${ghostSets}` : ''}
                value={logSets}
                onChange={e => setLogSets(e.target.value)}
              />
            </Box>
            <Box>
              <FormControlLabel
                control={<Switch checked={saveRest} onChange={e => setSaveRest(e.target.checked)} />}
                label={
                  logRestSec
                    ? `Save rest (${formatClockSeconds(Number(logRestSec))} average)`
                    : 'Save rest'
                }
              />
              <Collapse in={saveRest}>
                <Box sx={{ pt: 1 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Rest between sets (sec)"
                    placeholder="e.g. 120"
                    value={logRestSec}
                    onChange={e => setLogRestSec(e.target.value)}
                  />
                </Box>
              </Collapse>
            </Box>
            <TextField
              fullWidth
              label="Notes (optional)"
              size="small"
              multiline
              rows={2}
              value={logNotes}
              onChange={e => setLogNotes(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button fullWidth variant="contained" onClick={handleSaveLogToDB} disabled={isSavingLog} sx={{ bgcolor: '#00e096', color: '#000', borderRadius: 3 }}>
              Save Log
            </Button>
          </DialogActions>
        </Dialog>

      </Box>
    </LocalizationProvider>
  );
}