// src/pages/Manual.tsx
import React, { useState, useMemo, useEffect } from 'react';
import { 
  Box, Typography, Paper, Button, TextField, 
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton, 
  Collapse, Chip, Select, MenuItem, InputAdornment 
} from '@mui/material';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import ConstructionIcon from '@mui/icons-material/Construction';
import DeleteIcon from '@mui/icons-material/Delete';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import SearchIcon from '@mui/icons-material/Search';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { enGB } from 'date-fns/locale';
import { useUnit } from '../context/UnitContext';
import { useNavigate } from 'react-router-dom';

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

const inferEquipmentFromName = (name: string): string => {
  const lower = name.toLowerCase();
  if (lower.includes('dumbbell') || lower.includes('db')) return 'Dumbbell';
  if (lower.includes('machine') || lower.includes('cable') || lower.includes('pulldown') || lower.includes('pushdown')) return 'Machine/Cable';
  if (lower.includes('smith')) return 'Smith';
  if (lower.includes('bodyweight') || lower.includes('pull-up') || lower.includes('dip') || lower.includes('push-up')) return 'Bodyweight';
  return 'Barbell';
};

export default function Manual() {
  const { unit, displayWeight, toDisplay, toDB } = useUnit();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<'SETUP' | 'WORKOUT'>(() => {
    try { return (localStorage.getItem('manual_phase') as any) || 'SETUP'; }
    catch (e) { return 'SETUP'; }
  });

  const [selectedExercisesList, setSelectedExercisesList] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('manual_selected');
      return saved ? JSON.parse(saved) || [] : [];
    } catch (e) { return []; }
  });

  const [setupEquipment, setSetupEquipment] = useState<Record<string, string>>({});
  const [setupSearch, setSetupSearch] = useState('');

  const [workoutData, setWorkoutData] = useState<WorkoutSessionData | null>(() => {
    try {
      const saved = localStorage.getItem('manual_workout');
      return saved ? JSON.parse(saved) : null;
    } catch (e) { return null; }
  });

  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');

  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [swapSearch, setSwapSearch] = useState('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addCategory, setAddCategory] = useState('All');
  const [addSubcategory, setAddSubcategory] = useState('All');
  const [addEquipment, setAddEquipment] = useState('Barbell');

  const [pendingRemoveSetupName, setPendingRemoveSetupName] = useState<string | null>(null);
  const [pendingRemoveWorkoutIndex, setPendingRemoveWorkoutIndex] = useState<number | null>(null);

  const [completedExercises, setCompletedExercises] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('manual_completed');
      return saved ? JSON.parse(saved) || {} : {};
    } catch (e) { return {}; }
  });

  const [loggedExercises, setLoggedExercises] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('manual_logged');
      return saved ? JSON.parse(saved) || {} : {};
    } catch (e) { return {}; }
  });

  const [expandedCells, setExpandedCells] = useState<Record<string, boolean>>({});
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [activeLoggingExercise, setActiveLoggingExercise] = useState<string>('');

  const [ghostWeight, setGhostWeight] = useState<string | number>('');
  const [ghostReps, setGhostReps] = useState<string | number>('');

  const [logCategory, setLogCategory] = useState('Custom');
  const [logEquipment, setLogEquipment] = useState('Barbell');
  const [logWeight, setLogWeight] = useState<string | number>('');
  const [logReps, setLogReps] = useState<string | number>('');
  const [logSets, setLogSets] = useState<string | number>('1');
  const [logNotes, setLogNotes] = useState<string>('');
  const [logTimestamp, setLogTimestamp] = useState<number>(Date.now());
  const [isSavingLog, setIsSavingLog] = useState(false);

  const logSet = useMutation(api.lifts.logSet);
  const exercisesDB = useQuery(api.exercises.getExercises, { category: "" });
  const allLiftsDB = useQuery(api.lifts.getLifts, {}) || [];

  useEffect(() => { localStorage.setItem('manual_phase', phase); }, [phase]);
  useEffect(() => { localStorage.setItem('manual_selected', JSON.stringify(selectedExercisesList)); }, [selectedExercisesList]);
  useEffect(() => { localStorage.setItem('manual_completed', JSON.stringify(completedExercises)); }, [completedExercises]);
  useEffect(() => { localStorage.setItem('manual_logged', JSON.stringify(loggedExercises)); }, [loggedExercises]);
  useEffect(() => {
    if (workoutData) localStorage.setItem('manual_workout', JSON.stringify(workoutData));
    else localStorage.removeItem('manual_workout');
  }, [workoutData]);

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
    return exercisesDB.filter(ex => {
      const catMatch = activeCategory === 'All' || String(ex?.category || '') === activeCategory;
      const subMatch = activeSubcategory === 'All' || String(ex?.subcategory || '') === activeSubcategory;
      const searchMatch = !setupSearch || String(ex?.name || '').toLowerCase().includes(setupSearch.toLowerCase());
      return catMatch && subMatch && searchMatch;
    });
  }, [exercisesDB, activeCategory, activeSubcategory, setupSearch]);

  const filteredAddExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    return exercisesDB.filter(ex => {
      const catMatch = addCategory === 'All' || String(ex?.category || '') === addCategory;
      const subMatch = addSubcategory === 'All' || String(ex?.subcategory || '') === addSubcategory;
      const searchMatch = !addSearch || String(ex?.name || '').toLowerCase().includes(addSearch.toLowerCase());
      return catMatch && subMatch && searchMatch;
    });
  }, [exercisesDB, addCategory, addSubcategory, addSearch]);

  const filteredSwapExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    if (!swapSearch) return exercisesDB.slice(0, 15);
    return exercisesDB.filter(ex => String(ex?.name || '').toLowerCase().includes(swapSearch.toLowerCase())).slice(0, 15);
  }, [exercisesDB, swapSearch]);

  const handleToggleExerciseSelection = (name: string) => {
    if (selectedExercisesList.includes(name)) {
      setSelectedExercisesList(prev => prev.filter(e => e !== name));
    } else {
      setSelectedExercisesList(prev => [...prev, name]);
      const lastLift = allLiftsDB.filter(l => l.exerciseName === name).sort((a, b) => b.timestamp - a.timestamp)[0];
      let eq = lastLift?.equipmentType;
      if (eq === 'Machine' || eq === 'Cable') eq = 'Machine/Cable';
      if (!eq) eq = inferEquipmentFromName(name);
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
      equipment: setupEquipment[name] || inferEquipmentFromName(name),
      notes: ""
    }));

    setWorkoutData({ title: "Custom Workout", focus: "General Strength", mainBlock });
    setPhase('WORKOUT');
  };

  const handleAddExerciseConfirm = (newName: string) => {
    if (!workoutData) return;
    const lastLift = allLiftsDB.filter(l => l.exerciseName === newName).sort((a, b) => b.timestamp - a.timestamp)[0];
    let eq = addEquipment || lastLift?.equipmentType || inferEquipmentFromName(newName);

    const newEx = {
      name: newName,
      equipment: eq,
      notes: ""
    };
    setWorkoutData({ ...workoutData, mainBlock: [...workoutData.mainBlock, newEx] });
    setIsAddOpen(false);
    setAddSearch('');
  };

  const handleSwapExercise = (newName: string) => {
    if (!workoutData || swapTargetIndex === null) return;
    const newWorkout = { ...workoutData };
    const lastLift = allLiftsDB.filter(l => l.exerciseName === newName).sort((a, b) => b.timestamp - a.timestamp)[0];
    let eq = lastLift?.equipmentType;
    if (eq === 'Machine' || eq === 'Cable') eq = 'Machine/Cable';
    if (!eq) eq = inferEquipmentFromName(newName);

    newWorkout.mainBlock[swapTargetIndex].name = newName;
    newWorkout.mainBlock[swapTargetIndex].equipment = eq;

    setWorkoutData(newWorkout);
    setSwapTargetIndex(null);
    setSwapSearch('');
  };

  const updateEquipment = (index: number, eq: string) => {
    if (!workoutData) return;
    const updated = [...workoutData.mainBlock];
    updated[index].equipment = eq;
    setWorkoutData({ ...workoutData, mainBlock: updated });
  };

  const moveExercise = (index: number, direction: 'up' | 'down') => {
    if (!workoutData) return;
    const list = [...workoutData.mainBlock];
    if (direction === 'up' && index > 0) {
      const temp = list[index];
      list[index] = list[index - 1];
      list[index - 1] = temp;
    } else if (direction === 'down' && index < list.length - 1) {
      const temp = list[index];
      list[index] = list[index + 1];
      list[index + 1] = temp;
    }
    setWorkoutData({ ...workoutData, mainBlock: list });
  };

  const clearSession = () => {
    setWorkoutData(null);
    setCompletedExercises({});
    setLoggedExercises({});
    setExpandedCells({});
    setSelectedExercisesList([]);
    setSetupEquipment({});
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
    setActiveLoggingExercise(exerciseName);
    setLogTimestamp(Date.now());
    const dbMatch = exercisesDB?.find(ex => String(ex?.name || '').toLowerCase() === exerciseName.toLowerCase());
    const lastLift = allLiftsDB.filter(l => String(l?.exerciseName || '').toLowerCase() === exerciseName.toLowerCase() && (l.equipmentType || 'Barbell') === equipment).sort((a, b) => b.timestamp - a.timestamp)[0];

    setLogCategory(dbMatch?.category || 'Custom');
    setLogEquipment(equipment);

    setGhostWeight(lastLift?.weight > 0 ? toDisplay(lastLift.weight) : '');
    setGhostReps(lastLift?.reps || '');

    setLogWeight('');
    setLogReps('');
    setLogSets('1');
    setLogNotes('');

    setLogModalOpen(true);
  };

  const handleSaveLogToDB = async () => {
    setIsSavingLog(true);
    try {
      const finalWeight = logWeight !== '' ? parseFloat(String(logWeight)) : parseFloat(String(ghostWeight).replace(/[^\d.-]/g, ''));
      const finalReps = logReps !== '' ? parseInt(String(logReps)) : parseInt(String(ghostReps).replace(/[^\d.-]/g, ''));
      const finalSets = logSets !== '' ? parseInt(String(logSets)) : 1;

      await logSet({
        exerciseName: activeLoggingExercise, category: logCategory, equipmentType: logEquipment,
        weight: toDB(finalWeight || 0), reps: finalReps || 0, sets: finalSets || 1, notes: logNotes || undefined, timestamp: logTimestamp,
      });
      setLoggedExercises(prev => ({ ...prev, [activeLoggingExercise]: true }));
      setCompletedExercises(prev => ({ ...prev, [activeLoggingExercise]: true }));
      setLogModalOpen(false);
    } finally { setIsSavingLog(false); }
  };

  const renderLiftHistory = (exerciseName: string, equipment: string, recentE1RM_Display?: number) => {
    const history = allLiftsDB.filter(l => String(l?.exerciseName || '').toLowerCase() === exerciseName.toLowerCase() && (l.equipmentType || 'Barbell') === equipment).sort((a, b) => b.timestamp - a.timestamp).slice(0, 3);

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
          <Paper sx={{ p: 2, mt: 1, bgcolor: 'rgba(0,0,0,0.3)', borderRadius: 2, display: 'flex', justifyContent: 'center', gap: 2, border: '1px solid rgba(255,255,255,0.05)' }}>
            <Box sx={{ flex: 1, textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', pr: 2 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: '#00d4ff' }}>{Math.round(e4RM)} {unit}</Typography>
              <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>Target (4 Reps)</Typography>
            </Box>
            <Box sx={{ flex: 1, textAlign: 'center' }}>
              <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: '#d2a8ff' }}>{Math.round(e8RM)} {unit}</Typography>
              <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>Target (8 Reps)</Typography>
            </Box>
          </Paper>
        ) : (
          <Paper sx={{ p: 1.5, mt: 1, bgcolor: 'rgba(0,0,0,0.2)', borderRadius: 2, textAlign: 'center' }}>
            <Typography sx={{ fontStyle: 'italic', color: 'text.secondary', fontSize: '0.8rem' }}>Set baseline lift to generate targets.</Typography>
          </Paper>
        )}

        <Box sx={{ bgcolor: 'rgba(0,0,0,0.2)', borderRadius: 2, p: 1.5 }}>
          {history.length > 0 ? (
            history.map((lift, i) => (
              <Box key={i} sx={{ display: 'flex', flexDirection: 'column', py: 0.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" sx={{ color: i === 0 ? '#00e096' : '#8a8a9a' }}>
                    {lift.weight > 0 ? displayWeight(lift.weight) : (lift.equipmentType === 'Bodyweight' ? 'BW' : 'Unlabeled')} × {lift.reps} reps
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#555566' }}>{new Date(lift.timestamp).toLocaleDateString()}</Typography>
                </Box>
                {lift.notes && (
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontStyle: 'italic', mt: 0.25 }}>"{lift.notes}"</Typography>
                )}
              </Box>
            ))
          ) : (
            <Typography variant="body2" sx={{ color: '#8a8a9a', fontStyle: 'italic', textAlign: 'center', py: 1 }}>No history found for {equipment}.</Typography>
          )}
          <Button fullWidth size="small" onClick={navToProgress} sx={{ mt: 1.5, color: '#00e096', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', pt: 1 }}>
            Full Progress Chart 📈
          </Button>
        </Box>
      </Box>
    );
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={enGB}>
      <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 3, md: 5 }, pb: 10, maxWidth: { xs: 480, md: 900 }, mx: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Box>
            <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#00e096', textTransform: 'uppercase', mb: 0.5 }}>Workout Builder</Typography>
            <Typography variant="h3" sx={{ fontWeight: 800, lineHeight: 1.1, display: 'flex', alignItems: 'center', gap: 1 }}>
              Builder <ConstructionIcon sx={{ color: '#00e096', fontSize: '2rem' }} />
            </Typography>
          </Box>
          {phase === 'WORKOUT' && <Button size="small" color="error" onClick={clearSession}>End Session</Button>}
        </Box>

        {phase === 'SETUP' && (
          <Paper sx={{ p: 3, borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <TextField
              fullWidth size="small" placeholder="Search exercise library..."
              value={setupSearch} onChange={e => setSetupSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: '#00e096', fontSize: '1.2rem' }} /></InputAdornment> }}
            />

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip label="All Patterns" onClick={() => { setActiveCategory('All'); setActiveSubcategory('All'); }} sx={{ fontWeight: 700, bgcolor: activeCategory === 'All' ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }} />
              {categories.map(cat => <Chip key={cat} label={cat} onClick={() => { setActiveCategory(cat); setActiveSubcategory('All'); }} sx={{ fontWeight: 700, bgcolor: activeCategory === cat ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }} />)}
            </Box>
            {subcategories.length > 0 && (
              <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1 }}>
                <Chip size="small" label="All Muscles" onClick={() => setActiveSubcategory('All')} sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === 'All' ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }} />
                {subcategories.map(sub => <Chip key={sub} size="small" label={sub} onClick={() => setActiveSubcategory(sub)} sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === sub ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }} />)}
              </Box>
            )}

            <Box sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography sx={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', fontWeight: 700 }}>Select Exercises</Typography>
                {selectedExercisesList.length > 0 && <Chip size="small" label={`${selectedExercisesList.length} Selected`} sx={{ bgcolor: 'rgba(0, 224, 150, 0.2)', color: '#00e096', fontWeight: 800 }} />}
              </Box>

              <Box sx={{ maxHeight: 380, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2 }}>
                {displayedExercises.map((ex, idx) => {
                  const safeName = String(ex?.name || 'Unnamed Exercise');
                  const isSelected = selectedExercisesList.includes(safeName);
                  return (
                    <Box 
                      key={ex?._id || idx} 
                      onClick={() => handleToggleExerciseSelection(safeName)}
                      sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 1.5, borderBottom: '1px solid rgba(255,255,255,0.03)', cursor: 'pointer', bgcolor: isSelected ? 'rgba(0,224,150,0.05)' : 'transparent' }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
                        <IconButton size="small" sx={{ color: isSelected ? '#00e096' : 'rgba(255,255,255,0.3)', p: 0 }}>
                          {isSelected ? <CheckBoxIcon /> : <CheckBoxOutlineBlankIcon />}
                        </IconButton>
                        <Typography sx={{ fontWeight: isSelected ? 700 : 500 }}>{safeName}</Typography>
                      </Box>
                      {isSelected && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Select
                            size="small"
                            value={setupEquipment[safeName] || 'Barbell'}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setSetupEquipment(prev => ({ ...prev, [safeName]: e.target.value }))}
                            sx={{ height: 30, fontSize: '0.75rem', borderRadius: 2, minWidth: 120, bgcolor: 'rgba(255,255,255,0.08)', '& fieldset': { border: 'none' } }}
                          >
                            {EQUIPMENT_TYPES.map(eq => <MenuItem key={eq.value} value={eq.value} sx={{ fontSize: '0.8rem' }}>{eq.emoji} {eq.value}</MenuItem>)}
                          </Select>
                          <IconButton size="small" onClick={(e) => { e.stopPropagation(); setPendingRemoveSetupName(safeName); }} sx={{ color: '#ff4d6d', opacity: 0.7, '&:hover': { opacity: 1 } }}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      )}
                    </Box>
                  );
                })}
              </Box>
            </Box>

            <Button fullWidth variant="contained" size="large" onClick={handleStartWorkout} disabled={selectedExercisesList.length === 0} sx={{ py: 1.8, bgcolor: '#00e096', color: '#000', fontWeight: 800, borderRadius: 3 }}>
              Start Workout 💪
            </Button>
          </Paper>
        )}

        {phase === 'WORKOUT' && workoutData && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#00e096', mb: 0.5 }}>Active Session</Typography>
            {workoutData.mainBlock?.map((ex, idx) => {
              const eq = ex.equipment || 'Barbell';
              const isDone = !!completedExercises[ex.name];

              const eqLifts = allLiftsDB.filter(l => l.exerciseName === ex.name && (l.equipmentType || 'Barbell') === eq);
              const recentEqLift = eqLifts.sort((a, b) => b.timestamp - a.timestamp)[0];
              const computedE1RM = recentEqLift ? (recentEqLift.e1rm ? recentEqLift.e1rm : (recentEqLift.reps <= 1 ? recentEqLift.weight : recentEqLift.weight * (1 + recentEqLift.reps / 30))) : 0;
              const recentE1RM_Display = computedE1RM > 0 ? Number(toDisplay(computedE1RM)) : 0;

              return (
                <Paper
                  key={ex.name + idx}
                  onClick={() => toggleCellExpand(ex.name)}
                  sx={{ p: 2, borderRadius: 3, cursor: 'pointer', bgcolor: isDone ? 'rgba(0, 224, 150, 0.05)' : 'rgba(255,255,255,0.03)', opacity: isDone ? 0.6 : 1 }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justify: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <IconButton 
                        onClick={(e) => handleToggleCheck(e, ex.name, eq, isDone)}
                        sx={{ color: isDone ? '#00e096' : 'rgba(255,255,255,0.4)', p: 0.5 }}
                      >
                        {isDone ? <CheckBoxIcon sx={{ fontSize: '1.6rem' }} /> : <CheckBoxOutlineBlankIcon sx={{ fontSize: '1.6rem' }} />}
                      </IconButton>
                      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        <Typography sx={{ fontWeight: 700, textDecoration: isDone ? 'line-through' : 'none' }}>
                          {ex.name} {loggedExercises[ex.name] && <Typography component="span" sx={{ fontSize: '0.65rem', fontWeight: 800, bgcolor: 'rgba(0, 224, 150, 0.2)', color: '#00e096', px: 1, py: 0.3, borderRadius: 2, ml: 1 }}>Logged</Typography>}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#8a8a9a' }}>{eq} | Baseline: {recentE1RM_Display > 0 ? "Avail." : "Set"}</Typography>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveExercise(idx, 'up'); }} disabled={idx === 0} sx={{ color: 'rgba(255,255,255,0.5)' }}><KeyboardArrowUpIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveExercise(idx, 'down'); }} disabled={idx === workoutData.mainBlock.length - 1} sx={{ color: 'rgba(255,255,255,0.5)' }}><KeyboardArrowDownIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); setSwapTargetIndex(idx); }} sx={{ color: 'rgba(255,255,255,0.5)' }}><SwapHorizIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); setPendingRemoveWorkoutIndex(idx); }} sx={{ color: '#ff4d6d', opacity: 0.7, '&:hover': { opacity: 1 } }}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>

                  <Collapse in={expandedCells[ex.name]}>
                    <Box sx={{ pl: { xs: 4, sm: 5 }, pr: 2, pb: 1, pt: 1 }}>
                      {renderLiftHistory(ex.name, eq, recentE1RM_Display)}
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2, mb: 1, p: 1.5, bgcolor: 'rgba(0,0,0,0.2)', borderRadius: 2 }}>
                        <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase' }}>Equipment Type</Typography>
                        <Select size="small" value={eq} onChange={(e) => updateEquipment(idx, e.target.value)} onClick={(e) => e.stopPropagation()} sx={{ height: 30, fontSize: '0.8rem', borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', '& fieldset': { border: 'none' } }}>
                          {EQUIPMENT_TYPES.map(type => <MenuItem key={type.value} value={type.value} sx={{ fontSize: '0.8rem' }}>{type.emoji} {type.value}</MenuItem>)}
                        </Select>
                      </Box>
                    </Box>
                  </Collapse>
                </Paper>
              );
            })}
            <Button size="small" variant="outlined" onClick={() => setIsAddOpen(true)} sx={{ mt: 1, color: '#00e096', borderColor: 'rgba(0, 224, 150, 0.5)' }}>+ Add Exercise</Button>
          </Box>
        )}

        {/* ADD EXERCISE DIALOG */}
        <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle sx={{ fontWeight: 800 }}>Add Exercise to Session</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              fullWidth size="small" placeholder="Search exercises..."
              value={addSearch} onChange={e => setAddSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: '#00e096' }} /></InputAdornment> }}
            />
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip size="small" label="All Patterns" onClick={() => setAddCategory('All')} sx={{ fontWeight: 700, bgcolor: addCategory === 'All' ? 'rgba(0,224,150,0.2)' : 'transparent' }} />
              {categories.map(c => (
                <Chip key={c} size="small" label={c} onClick={() => setAddCategory(c)} sx={{ fontWeight: 700, bgcolor: addCategory === c ? 'rgba(0,224,150,0.2)' : 'transparent' }} />
              ))}
            </Box>
            <Select size="small" fullWidth value={addEquipment} onChange={e => setAddEquipment(e.target.value)}>
              {EQUIPMENT_TYPES.map(eq => <MenuItem key={eq.value} value={eq.value}>{eq.emoji} {eq.value}</MenuItem>)}
            </Select>
            <Box sx={{ maxHeight: 260, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 2 }}>
              {filteredAddExercises.map(ex => (
                <MenuItem key={ex._id} onClick={() => handleAddExerciseConfirm(String(ex.name))}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                    <Typography sx={{ fontWeight: 600 }}>{ex.name}</Typography>
                    <Chip label={ex.category} size="small" sx={{ fontSize: '0.65rem', height: 18 }} />
                  </Box>
                </MenuItem>
              ))}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setIsAddOpen(false)}>Cancel</Button>
          </DialogActions>
        </Dialog>

        {/* SWAP DIALOG */}
        <Dialog open={swapTargetIndex !== null} onClose={() => setSwapTargetIndex(null)} fullWidth maxWidth="xs">
          <DialogTitle sx={{ fontWeight: 800 }}>Swap Exercise</DialogTitle>
          <DialogContent>
            <TextField fullWidth size="small" placeholder="Search..." value={swapSearch} onChange={e => setSwapSearch(e.target.value)} sx={{ my: 1.5 }} />
            <Box sx={{ maxHeight: 280, overflowY: 'auto' }}>
              {filteredSwapExercises.map(ex => (
                <MenuItem key={ex.name} onClick={() => handleSwapExercise(String(ex.name))}>
                  <Typography sx={{ fontWeight: 600 }}>{ex.name}</Typography>
                </MenuItem>
              ))}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setSwapTargetIndex(null)}>Cancel</Button>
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
            <Button onClick={() => setPendingRemoveSetupName(null)}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmRemoveSetupExercise}>Remove</Button>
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
            <Button onClick={() => setPendingRemoveWorkoutIndex(null)}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmRemoveWorkoutExercise}>Remove</Button>
          </DialogActions>
        </Dialog>

        {/* LOG SET MODAL */}
        <Dialog open={logModalOpen} onClose={() => setLogModalOpen(false)}>
          <DialogTitle sx={{ fontWeight: 800, color: '#00d4ff' }}>Log Set</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Typography variant="h5" sx={{ fontWeight: 900 }}>{activeLoggingExercise}</Typography>
            <DateTimePicker label="Time" value={new Date(logTimestamp)} onChange={(v) => v && setLogTimestamp(v.getTime())} slotProps={{ textField: { size: 'small', fullWidth: true } }} />
            <Select size="small" value={logEquipment} onChange={(e) => setLogEquipment(e.target.value)}>
              {EQUIPMENT_TYPES.map(eq => <MenuItem key={eq.value} value={eq.value}>{eq.emoji} {eq.value}</MenuItem>)}
            </Select>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField fullWidth type="text" inputMode="decimal" label={`Weight (${unit})`} placeholder={ghostWeight ? `Prev: ${ghostWeight}` : '0'} value={logWeight} onChange={e => setLogWeight(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Reps" placeholder={ghostReps ? `Prev: ${ghostReps}` : '0'} value={logReps} onChange={e => setLogReps(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Sets" value={logSets} onChange={e => setLogSets(e.target.value)} />
            </Box>
            <TextField fullWidth label="Notes (optional)" size="small" multiline rows={2} value={logNotes} onChange={e => setLogNotes(e.target.value)} />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button fullWidth variant="contained" onClick={handleSaveLogToDB} disabled={isSavingLog} sx={{ bgcolor: '#00e096', color: '#000' }}>Save Log</Button>
          </DialogActions>
        </Dialog>

      </Box>
    </LocalizationProvider>
  );
}