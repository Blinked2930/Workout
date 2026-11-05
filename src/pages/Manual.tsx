// src/pages/Manual.tsx
import React, { useState, useMemo, useEffect } from 'react';
import { 
  Box, Typography, Paper, Button, Checkbox, Divider, TextField, 
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton, 
  Collapse, Chip, Select, MenuItem 
} from '@mui/material';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import ConstructionIcon from '@mui/icons-material/Construction';
import DeleteIcon from '@mui/icons-material/Delete';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { enGB } from 'date-fns/locale';
import { useUnit } from '../context/UnitContext';
import { useNavigate } from 'react-router-dom';

interface WorkoutBlockItem {
  name: string;
  equipment?: string;
  sets?: number;
  repsMin?: number;
  repsMax?: number;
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
  const [setupSets, setSetupSets] = useState<Record<string, string>>({});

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
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');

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
  const [ghostSets, setGhostSets] = useState<string | number>('');

  const [logCategory, setLogCategory] = useState('Custom');
  const [logEquipment, setLogEquipment] = useState('Barbell');
  const [logWeight, setLogWeight] = useState<string | number>('');
  const [logReps, setLogReps] = useState<string | number>('');
  const [logSets, setLogSets] = useState<string | number>('');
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
      return catMatch && subMatch;
    });
  }, [exercisesDB, activeCategory, activeSubcategory]);

  const filteredSwapExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    if (!swapSearch) return exercisesDB.slice(0, 15);
    return exercisesDB.filter(ex => String(ex?.name || '').toLowerCase().includes(swapSearch.toLowerCase())).slice(0, 15);
  }, [exercisesDB, swapSearch]);

  const filteredAddExercises = useMemo(() => {
    if (!Array.isArray(exercisesDB)) return [];
    if (!addSearch) return exercisesDB.slice(0, 15);
    return exercisesDB.filter(ex => String(ex?.name || '').toLowerCase().includes(addSearch.toLowerCase())).slice(0, 15);
  }, [exercisesDB, addSearch]);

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

  const handleRemoveExerciseFromSetup = (name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedExercisesList(prev => prev.filter(item => item !== name));
  };

  const handleStartWorkout = () => {
    if (selectedExercisesList.length === 0) return;

    const mainBlock = selectedExercisesList.map(name => ({
      name,
      equipment: setupEquipment[name] || inferEquipmentFromName(name),
      sets: setupSets[name] ? parseInt(setupSets[name]) : undefined,
      repsMin: 4,
      repsMax: 15,
      notes: ""
    }));

    setWorkoutData({ title: "Custom Workout", focus: "General Strength", mainBlock });
    setPhase('WORKOUT');
  };

  const handleRemoveExerciseFromWorkout = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!workoutData) return;
    const updated = [...workoutData.mainBlock];
    updated.splice(index, 1);
    setWorkoutData({ ...workoutData, mainBlock: updated });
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

  const handleAddExercise = (newName: string) => {
    if (!workoutData) return;
    const lastLift = allLiftsDB.filter(l => l.exerciseName === newName).sort((a, b) => b.timestamp - a.timestamp)[0];
    let eq = lastLift?.equipmentType;
    if (eq === 'Machine' || eq === 'Cable') eq = 'Machine/Cable';
    if (!eq) eq = inferEquipmentFromName(newName);

    const newEx = { name: newName, equipment: eq, repsMin: 4, repsMax: 15, notes: "" };
    setWorkoutData({ ...workoutData, mainBlock: [...workoutData.mainBlock, newEx] });
    setIsAddOpen(false);
    setAddSearch('');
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
    setSetupSets({});
    setPhase('SETUP');
  };

  const toggleCellExpand = (exerciseName: string) => {
    setExpandedCells(prev => ({ ...prev, [exerciseName]: !prev[exerciseName] }));
  };

  const openLogger = (exerciseName: string, equipment: string, suggestedWeight?: number | string, suggestedReps?: number | string, suggestedSets?: number | string) => {
    setActiveLoggingExercise(exerciseName);
    setLogTimestamp(Date.now());
    const dbMatch = exercisesDB?.find(ex => String(ex?.name || '').toLowerCase() === exerciseName.toLowerCase());
    const lastLift = allLiftsDB.filter(l => String(l?.exerciseName || '').toLowerCase() === exerciseName.toLowerCase() && (l.equipmentType || 'Barbell') === equipment).sort((a, b) => b.timestamp - a.timestamp)[0];

    setLogCategory(dbMatch?.category || 'Custom');
    setLogEquipment(equipment);

    setGhostWeight(suggestedWeight !== undefined && suggestedWeight !== '' ? suggestedWeight : (lastLift?.weight > 0 ? toDisplay(lastLift.weight) : ''));
    setGhostReps(suggestedReps !== undefined && suggestedReps !== '' ? suggestedReps : (lastLift?.reps || ''));
    setGhostSets(suggestedSets !== undefined ? suggestedSets : '');

    setLogWeight('');
    setLogReps('');
    setLogSets('');
    setLogNotes('');

    setLogModalOpen(true);
  };

  const handleSaveLogToDB = async () => {
    setIsSavingLog(true);
    try {
      const finalWeight = logWeight !== '' ? parseFloat(String(logWeight)) : parseFloat(String(ghostWeight).replace(/[^\d.-]/g, ''));
      const finalReps = logReps !== '' ? parseInt(String(logReps)) : parseInt(String(ghostReps).replace(/[^\d.-]/g, ''));
      const finalSets = logSets !== '' ? parseInt(String(logSets)) : (ghostSets !== '' ? parseInt(String(ghostSets)) : 1);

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
          <Paper sx={{ p: 3, borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip label="All Patterns" onClick={() => { setActiveCategory('All'); setActiveSubcategory('All'); }} sx={{ fontWeight: 700, bgcolor: activeCategory === 'All' ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }} />
              {categories.map(cat => <Chip key={cat} label={cat} onClick={() => { setActiveCategory(cat); setActiveSubcategory('All'); }} sx={{ fontWeight: 700, bgcolor: activeCategory === cat ? 'rgba(0, 224, 150, 0.2)' : 'transparent' }} />)}
            </Box>
            {subcategories.length > 0 && (
              <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1.5 }}>
                <Chip size="small" label="All Muscles" onClick={() => setActiveSubcategory('All')} sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === 'All' ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }} />
                {subcategories.map(sub => <Chip key={sub} size="small" label={sub} onClick={() => setActiveSubcategory(sub)} sx={{ fontWeight: 600, py: 1.5, bgcolor: activeSubcategory === sub ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255,255,255,0.03)' }} />)}
              </Box>
            )}

            <Box sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography sx={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', fontWeight: 700 }}>Select Exercises</Typography>
                {selectedExercisesList.length > 0 && <Chip size="small" label={`${selectedExercisesList.length} Selected`} sx={{ bgcolor: 'rgba(0, 224, 150, 0.2)', color: '#00e096', fontWeight: 800 }} />}
              </Box>

              <Box sx={{ maxHeight: 360, overflowY: 'auto', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2 }}>
                {displayedExercises.map((ex, idx) => {
                  const safeName = String(ex?.name || 'Unnamed Exercise');
                  const isSelected = selectedExercisesList.includes(safeName);
                  return (
                    <Box key={ex?._id || idx} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 1, borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                      <Box onClick={() => handleToggleExerciseSelection(safeName)} sx={{ display: 'flex', alignItems: 'center', cursor: 'pointer', flex: 1 }}>
                        <Checkbox checked={isSelected} sx={{ color: '#00e096' }} />
                        <Typography sx={{ fontWeight: 600 }}>{safeName}</Typography>
                      </Box>
                      {isSelected && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <TextField
                            placeholder="Sets"
                            size="small"
                            type="number"
                            value={setupSets[safeName] || ''}
                            onChange={(e) => setSetupSets({ ...setupSets, [safeName]: e.target.value })}
                            sx={{ width: 65, '& input': { py: 0.5, px: 1, fontSize: '0.75rem', textAlign: 'center' } }}
                          />
                          <Select
                            size="small"
                            value={setupEquipment[safeName] || 'Barbell'}
                            onChange={(e) => setSetupEquipment(prev => ({ ...prev, [safeName]: e.target.value }))}
                            sx={{ height: 28, fontSize: '0.75rem', borderRadius: 2, minWidth: 100, bgcolor: 'rgba(255,255,255,0.05)', '& fieldset': { border: 'none' } }}
                          >
                            {EQUIPMENT_TYPES.map(eq => <MenuItem key={eq.value} value={eq.value} sx={{ fontSize: '0.8rem' }}>{eq.emoji} {eq.value}</MenuItem>)}
                          </Select>
                          <IconButton size="small" onClick={(e) => handleRemoveExerciseFromSetup(safeName, e)} sx={{ color: '#ff4d6d', opacity: 0.7, '&:hover': { opacity: 1 } }}>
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
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: '#00e096', mb: 1 }}>Main Workout Block</Typography>
              {workoutData.mainBlock?.map((ex, idx) => {
                const eq = ex.equipment || 'Barbell';
                const setsLabel = ex.sets ? `${ex.sets} Sets` : 'Sets: Open';

                const eqLifts = allLiftsDB.filter(l => l.exerciseName === ex.name && (l.equipmentType || 'Barbell') === eq);
                const recentEqLift = eqLifts.sort((a, b) => b.timestamp - a.timestamp)[0];
                const computedE1RM = recentEqLift ? (recentEqLift.e1rm ? recentEqLift.e1rm : (recentEqLift.reps <= 1 ? recentEqLift.weight : recentEqLift.weight * (1 + recentEqLift.reps / 30))) : 0;
                const recentE1RM_Display = computedE1RM > 0 ? Number(toDisplay(computedE1RM)) : 0;
                const targetWeight = recentEqLift?.weight ? recentEqLift.weight : null;

                return (
                  <Paper
                    key={ex.name + idx}
                    onClick={() => toggleCellExpand(ex.name)}
                    sx={{ p: 2, mb: 2, borderRadius: 3, cursor: 'pointer', bgcolor: completedExercises[ex.name] ? 'rgba(0, 224, 150, 0.05)' : 'rgba(255,255,255,0.03)', opacity: completedExercises[ex.name] ? 0.6 : 1 }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                        <Checkbox checked={!!completedExercises[ex.name]} onClick={(e) => handleCheckboxClick(e, ex.name, eq, !!completedExercises[ex.name], targetWeight || '', '', ex.sets)} sx={{ color: '#00e096', p: 0, mt: 0.8 }} />
                        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                          <Typography sx={{ fontWeight: 700, textDecoration: completedExercises[ex.name] ? 'line-through' : 'none' }}>
                            {ex.name} {loggedExercises[ex.name] && <Typography component="span" sx={{ fontSize: '0.65rem', fontWeight: 800, bgcolor: 'rgba(0, 224, 150, 0.2)', color: '#00e096', px: 1, py: 0.3, borderRadius: 2, ml: 1 }}>Logged</Typography>}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#8a8a9a', mt: 0.2 }}>{setsLabel} | Baselines: {recentE1RM_Display > 0 ? "Avail." : "Set"}</Typography>
                        </Box>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveExercise(idx, 'up'); }} disabled={idx === 0} sx={{ color: 'rgba(255,255,255,0.5)' }}><KeyboardArrowUpIcon fontSize="small" /></IconButton>
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); moveExercise(idx, 'down'); }} disabled={idx === workoutData.mainBlock.length - 1} sx={{ color: 'rgba(255,255,255,0.5)' }}><KeyboardArrowDownIcon fontSize="small" /></IconButton>
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setSwapTargetIndex(idx); }} sx={{ color: 'rgba(255,255,255,0.5)' }}><SwapHorizIcon fontSize="small" /></IconButton>
                        <IconButton size="small" onClick={(e) => handleRemoveExerciseFromWorkout(idx, e)} sx={{ color: '#ff4d6d', opacity: 0.7, '&:hover': { opacity: 1 } }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Box>

                    <Collapse in={expandedCells[ex.name]}>
                      <Box sx={{ pl: { xs: 4, sm: 5 }, pr: 2, pb: 1 }}>
                        {renderLiftHistory(ex.name, eq, recentE1RM_Display)}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2, mb: 1, p: 1.5, bgcolor: 'rgba(0,0,0,0.2)', borderRadius: 2 }}>
                          <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase' }}>Equipment</Typography>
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
          </Box>
        )}

        {/* ADD DIALOG */}
        <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)} fullWidth maxWidth="xs">
          <DialogTitle>Add Exercise</DialogTitle>
          <DialogContent>
            <TextField fullWidth placeholder="Search..." value={addSearch} onChange={e => setAddSearch(e.target.value)} sx={{ my: 2 }} />
            <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
              {filteredAddExercises.map(ex => (
                <MenuItem key={ex.name} onClick={() => handleAddExercise(String(ex.name))}>
                  <Box>
                    <Typography sx={{ fontWeight: 600 }}>{ex.name}</Typography>
                    <Typography sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>{ex.category}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </Box>
          </DialogContent>
        </Dialog>

        {/* SWAP DIALOG */}
        <Dialog open={swapTargetIndex !== null} onClose={() => setSwapTargetIndex(null)} fullWidth maxWidth="xs">
          <DialogTitle>Swap Exercise</DialogTitle>
          <DialogContent>
            <TextField fullWidth placeholder="Search..." value={swapSearch} onChange={e => setSwapSearch(e.target.value)} sx={{ my: 2 }} />
            <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
              {filteredSwapExercises.map(ex => (
                <MenuItem key={ex.name} onClick={() => handleSwapExercise(String(ex.name))}>
                  <Box>
                    <Typography sx={{ fontWeight: 600 }}>{ex.name}</Typography>
                    <Typography sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>{ex.category}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </Box>
          </DialogContent>
        </Dialog>

        {/* LOG MODAL */}
        <Dialog open={logModalOpen} onClose={() => setLogModalOpen(false)}>
          <DialogTitle sx={{ fontWeight: 800, color: '#00d4ff' }}>Log Set</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Typography variant="h5" sx={{ fontWeight: 900 }}>{activeLoggingExercise}</Typography>
            <DateTimePicker label="Time" value={new Date(logTimestamp)} onChange={(v) => v && setLogTimestamp(v.getTime())} slotProps={{ textField: { size: 'small', fullWidth: true } }} />
            <Select size="small" value={logEquipment} onChange={(e) => setLogEquipment(e.target.value)}>
              {EQUIPMENT_TYPES.map(eq => <MenuItem key={eq.value} value={eq.value}>{eq.emoji} {eq.value}</MenuItem>)}
            </Select>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField fullWidth type="text" inputMode="decimal" label={`Weight (${unit})`} placeholder={ghostWeight ? `Target: ${ghostWeight}` : ''} value={logWeight} onChange={e => setLogWeight(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Reps" placeholder={ghostReps ? `Target: ${ghostReps}` : ''} value={logReps} onChange={e => setLogReps(e.target.value)} />
              <TextField fullWidth type="text" inputMode="numeric" label="Sets" placeholder={ghostSets ? `Target: ${ghostSets}` : '1'} value={logSets} onChange={e => setLogSets(e.target.value)} />
            </Box>
            <TextField fullWidth label="Notes (optional)" size="small" multiline rows={2} value={logNotes} onChange={e => setLogNotes(e.target.value)} sx={{ mt: 1 }} />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button fullWidth variant="contained" onClick={handleSaveLogToDB} disabled={isSavingLog} sx={{ bgcolor: '#00e096', color: '#000' }}>Save Log</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </LocalizationProvider>
  );
}