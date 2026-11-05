// src/pages/Cardio.tsx
import React, { useState } from 'react';
import {
  Box, Typography, Paper, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Chip, IconButton,
  Snackbar, Alert, LinearProgress,
} from '@mui/material';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import FavoriteIcon from '@mui/icons-material/Favorite';
import { format } from 'date-fns';
import { enGB } from 'date-fns/locale';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

const MOVEMENT_TYPES = [
  { value: 'Run', emoji: '🏃' },
  { value: 'Walk', emoji: '🚶' },
  { value: 'Bike', emoji: '🚴' },
  { value: 'Swim', emoji: '🏊' },
  { value: 'Row', emoji: '🚣' },
  { value: 'Jump Rope', emoji: '🪢' },
  { value: 'Hike', emoji: '🥾' },
  { value: 'Elliptical', emoji: '⚙️' },
  { value: 'Stair Climb', emoji: '🪜' },
  { value: 'Martial Arts', emoji: '🥋' },
  { value: 'Sport', emoji: '⚽' },
  { value: 'Other', emoji: '⚡' },
];

const ZONES = [
  { value: 'Zone 1', emoji: '🩶', desc: 'Recovery · Easy effort', color: '#8e8e93' },
  { value: 'Zone 2', emoji: '💚', desc: 'Aerobic · Conversational pace', color: '#00e096' },
  { value: 'Zone 3', emoji: '💛', desc: 'Tempo · Moderate effort', color: '#ffb800' },
  { value: 'Zone 4', emoji: '🧡', desc: 'Threshold · Hard effort', color: '#ff7b00' },
  { value: 'Zone 5', emoji: '🔴', desc: 'Anaerobic · Maximum effort', color: '#ff4d6d' },
];

const emptyForm = () => ({
  movementType: 'Run',
  duration: '',
  distance: '',
  rpe: '',
  zone: 'Zone 2',
  avgHeartRate: '',
  maxHeartRate: '',
  notes: '',
  timestamp: Date.now(),
});

type FormState = ReturnType<typeof emptyForm>;

function CardioForm({
  form, onChange,
}: {
  form: FormState;
  onChange: (f: FormState) => void;
}) {
  const set = (key: keyof FormState, val: string | number) => onChange({ ...form, [key]: val });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={enGB}>
        <DateTimePicker
          label="Date & Time"
          value={new Date(form.timestamp)}
          onChange={(newValue) => {
            if (newValue) set('timestamp', newValue.getTime());
          }}
          format="MMM d, yyyy '·' h:mm a"
          slotProps={{
            textField: { 
              size: 'small', 
              fullWidth: true, 
              sx: { 
                mt: 1,
                '& .MuiInputBase-input': { fontWeight: 700, color: '#00e096' },
                '& .MuiOutlinedInput-root': {
                  bgcolor: 'rgba(0, 224, 150, 0.04)',
                  '& fieldset': { borderColor: 'rgba(0, 224, 150, 0.15)' },
                  '&:hover fieldset': { borderColor: 'rgba(0, 224, 150, 0.4)' },
                }
              } 
            }
          }}
        />
      </LocalizationProvider>

      <Box>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', mb: 1, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Primary HR Zone <Box component="span" sx={{ color: '#00d4ff' }}>*</Box>
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.75 }}>
          {ZONES.map(z => (
            <Paper
              key={z.value}
              onClick={() => set('zone', z.value)}
              sx={{
                p: 1, borderRadius: 2, cursor: 'pointer', textAlign: 'center',
                border: form.zone === z.value ? `2px solid ${z.color}` : '1px solid rgba(255,255,255,0.08)',
                bgcolor: form.zone === z.value ? `${z.color}18` : 'rgba(255,255,255,0.03)',
                transition: 'all 0.15s',
              }}
            >
              <Typography sx={{ fontSize: '1.1rem' }}>{z.emoji}</Typography>
              <Typography sx={{ fontWeight: 800, fontSize: '0.7rem', color: form.zone === z.value ? z.color : 'text.primary' }}>
                {z.value}
              </Typography>
            </Paper>
          ))}
        </Box>
      </Box>

      <Box>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', mb: 1, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Activity <Box component="span" sx={{ color: '#00d4ff' }}>*</Box>
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {MOVEMENT_TYPES.map(t => (
            <Chip
              key={t.value}
              label={`${t.emoji} ${t.value}`}
              onClick={() => set('movementType', t.value)}
              sx={{
                cursor: 'pointer', fontWeight: 700,
                bgcolor: form.movementType === t.value ? 'rgba(0,212,255,0.15)' : 'rgba(255,255,255,0.05)',
                color: form.movementType === t.value ? '#00d4ff' : 'text.secondary',
                border: form.movementType === t.value ? '1px solid rgba(0,212,255,0.4)' : '1px solid transparent',
              }}
            />
          ))}
        </Box>
      </Box>

      <TextField
        label="Duration (minutes)"
        type="number" size="small" fullWidth
        value={form.duration}
        onChange={e => set('duration', e.target.value)}
        inputProps={{ min: 1 }}
        required
      />

      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <TextField
          label="Distance (mi)" type="number" size="small" fullWidth
          value={form.distance} onChange={e => set('distance', e.target.value)}
          placeholder="optional" inputProps={{ min: 0, step: 0.1 }}
        />
        <TextField
          label="RPE (1–10)" type="number" size="small" fullWidth
          value={form.rpe} onChange={e => set('rpe', e.target.value)}
          placeholder="optional" inputProps={{ min: 1, max: 10 }}
        />
      </Box>

      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <TextField
          label="Avg HR (bpm)" type="number" size="small" fullWidth
          value={form.avgHeartRate} onChange={e => set('avgHeartRate', e.target.value)}
          placeholder="optional"
        />
        <TextField
          label="Max HR (bpm)" type="number" size="small" fullWidth
          value={form.maxHeartRate} onChange={e => set('maxHeartRate', e.target.value)}
          placeholder="optional"
        />
      </Box>

      <TextField
        label="Notes" size="small" fullWidth multiline rows={2}
        value={form.notes} onChange={e => set('notes', e.target.value)}
        placeholder="optional"
      />
    </Box>
  );
}

function GoalEditDialog({ open, zoneGoals, onClose, onSave }: {
  open: boolean; 
  zoneGoals: Record<string, number>;
  onClose: () => void;
  onSave: (goals: Record<string, number>) => void;
}) {
  const [goals, setGoals] = useState<Record<string, string>>({
    'Zone 1': (zoneGoals['Zone 1'] || 30).toString(),
    'Zone 2': (zoneGoals['Zone 2'] || 150).toString(),
    'Zone 3': (zoneGoals['Zone 3'] || 45).toString(),
    'Zone 4': (zoneGoals['Zone 4'] || 30).toString(),
    'Zone 5': (zoneGoals['Zone 5'] || 15).toString(),
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 800 }}>Edit 5-Zone Weekly Goals</Typography>
        <IconButton size="small" onClick={onClose}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 1 }}>
        {ZONES.map(z => (
          <TextField
            key={z.value}
            sx={{ mt: 1 }}
            label={`${z.emoji} ${z.value} goal (min/week)`}
            type="number" size="small" fullWidth
            value={goals[z.value] || '0'}
            onChange={e => setGoals({ ...goals, [z.value]: e.target.value })}
          />
        ))}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} sx={{ color: 'text.secondary' }}>Cancel</Button>
        <Button 
          variant="contained" 
          onClick={() => {
            const parsed: Record<string, number> = {};
            Object.entries(goals).forEach(([k, v]) => parsed[k] = parseInt(v) || 0);
            onSave(parsed);
          }} 
          sx={{ flex: 1 }}
        >
          Save Goals ✅
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function Cardio() {
  const [open, setOpen] = useState(false);
  const [editSession, setEditSession] = useState<any | null>(null);
  const [editGoalsOpen, setEditGoalsOpen] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [zoneGoals, setZoneGoals] = useState<Record<string, number>>({
    'Zone 1': 30,
    'Zone 2': 150,
    'Zone 3': 45,
    'Zone 4': 30,
    'Zone 5': 15,
  });
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const sessions = useQuery(api.cardio.getCardioSessions, {});
  const thisWeek = useQuery(api.cardio.getThisWeeksCardio);
  const logCardio = useMutation(api.cardio.logCardio);
  const updateCardio = useMutation(api.cardio.updateCardio);
  const deleteCardio = useMutation(api.cardio.deleteCardio);

  // Calculate actual minutes across all 5 zones (including legacy Anaerobic -> Zone 5 mapping)
  const zoneMinutes: Record<string, number> = {
    'Zone 1': 0, 'Zone 2': 0, 'Zone 3': 0, 'Zone 4': 0, 'Zone 5': 0,
  };

  thisWeek?.forEach(s => {
    let key = s.zone;
    if (key === 'Anaerobic') key = 'Zone 5';
    if (zoneMinutes[key] !== undefined) {
      zoneMinutes[key] += s.duration;
    } else {
      zoneMinutes['Zone 2'] += s.duration;
    }
  });

  const handleOpen = () => { setForm(emptyForm()); setOpen(true); };

  const handleEditOpen = (session: any) => {
    setEditSession(session);
    setForm({
      movementType: session.movementType,
      duration: session.duration.toString(),
      distance: session.distance?.toString() ?? '',
      rpe: session.rpe?.toString() ?? '',
      zone: session.zone === 'Anaerobic' ? 'Zone 5' : session.zone,
      avgHeartRate: session.avgHeartRate?.toString() ?? '',
      maxHeartRate: session.maxHeartRate?.toString() ?? '',
      notes: session.notes ?? '',
      timestamp: session.timestamp,
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.duration) return;

    try {
      const targetTimestamp = isNaN(new Date(form.timestamp).getTime()) ? Date.now() : new Date(form.timestamp).getTime();

      const payload = {
        movementType: form.movementType,
        duration: parseFloat(form.duration),
        distance: form.distance ? parseFloat(form.distance) : undefined,
        rpe: form.rpe ? parseFloat(form.rpe) : undefined,
        zone: form.zone,
        avgHeartRate: form.avgHeartRate ? parseFloat(form.avgHeartRate) : undefined,
        maxHeartRate: form.maxHeartRate ? parseFloat(form.maxHeartRate) : undefined,
        notes: form.notes || undefined,
        timestamp: targetTimestamp,
      };

      if (editSession) {
        await updateCardio({ id: editSession._id, ...payload });
        setSuccessMsg('Session updated! 🔄');
      } else {
        await logCardio(payload);
        setSuccessMsg('Cardio logged! 🔥');
      }
      setOpen(false);
      setEditSession(null);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to save cardio session.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      await deleteCardio({ id: deleteConfirmId as any });
      setSuccessMsg('Session deleted! 🗑️');
    } catch (err) {
      console.error(err);
      setErrorMsg('Error deleting session.');
    } finally {
      setDeleteConfirmId(null);
    }
  };

  return (
    <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 3, md: 5 }, pb: 2, maxWidth: { xs: 480, md: 900 }, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: '0.12em', mb: 0.5 }}>
          Cardio
        </Typography>
        <Typography variant="h4" sx={{ fontWeight: 800, lineHeight: 1.1 }}>
          Keep it<br />
          <Box component="span" sx={{ color: '#00d4ff' }}>moving 🏃</Box>
        </Typography>
      </Box>

      <Button
        fullWidth variant="contained" size="large" onClick={handleOpen}
        startIcon={<AddIcon />}
        sx={{
          py: 2, fontSize: '1.1rem', fontWeight: 800, borderRadius: 4, mb: 4,
          background: 'linear-gradient(135deg, #00e096 0%, #00a860 100%)',
          color: '#0d0d0f', boxShadow: '0 8px 32px rgba(0,224,150,0.3)',
        }}
      >
        Log Cardio
      </Button>

      {/* 5-Zone Weekly goals */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          5-Zone Weekly Goals
        </Typography>
        <IconButton size="small" onClick={() => setEditGoalsOpen(true)} sx={{ opacity: 0.5, '&:hover': { opacity: 1, color: '#00d4ff' } }}>
          <EditIcon sx={{ fontSize: '0.9rem' }} />
        </IconButton>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(5, 1fr)' }, gap: 1.5, mb: 4 }}>
        {ZONES.map(({ value, emoji, color }) => {
          const minutes = zoneMinutes[value] || 0;
          const goal = zoneGoals[value] || 0;
          const pct = goal > 0 ? Math.min((minutes / goal) * 100, 100) : 0;
          return (
            <Paper key={value} sx={{ p: 1.5, borderRadius: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                <Typography sx={{ fontSize: '0.85rem' }}>{emoji}</Typography>
                <Typography sx={{ fontWeight: 800, fontSize: '0.75rem', color }}>
                  {minutes}m <Box component="span" sx={{ fontSize: '0.65rem', color: 'text.secondary' }}>/ {goal}m</Box>
                </Typography>
              </Box>
              <Typography sx={{ fontWeight: 700, fontSize: '0.75rem', color, mb: 0.5 }}>{value}</Typography>
              <LinearProgress
                variant="determinate" value={pct}
                sx={{
                  height: 6, borderRadius: 3,
                  bgcolor: 'rgba(255,255,255,0.06)',
                  '& .MuiLinearProgress-bar': { borderRadius: 3, backgroundColor: color },
                }}
              />
            </Paper>
          );
        })}
      </Box>

      {/* Recent sessions */}
      <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.1em', mb: 1.5 }}>
        Recent Sessions
      </Typography>

      {sessions?.length === 0 ? (
        <Paper sx={{ p: 3, borderRadius: 3, textAlign: 'center', bgcolor: 'transparent', border: '1px dashed rgba(255,255,255,0.1)' }}>
          <Typography sx={{ fontSize: '1.5rem', mb: 1 }}>🏃</Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>No cardio logged yet. Get moving!</Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
          {sessions?.slice(0, 20).map(session => {
            const mt = MOVEMENT_TYPES.find(m => m.value === session.movementType);
            const normZone = session.zone === 'Anaerobic' ? 'Zone 5' : session.zone;
            const zoneInfo = ZONES.find(z => z.value === normZone) || ZONES[1];

            return (
              <Paper 
                key={session._id} 
                onClick={() => handleEditOpen(session)}
                sx={{ 
                  px: 2, py: 1.5, borderRadius: 3, display: 'flex', 
                  justifyContent: 'space-between', alignItems: 'center',
                  cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' }
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Typography sx={{ fontSize: '1.3rem' }}>{mt?.emoji ?? '⚡'}</Typography>
                  <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      {session.movementType}
                      {session.distance ? ` · ${session.distance} mi` : ''}
                    </Typography>
                    <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary' }}>
                      {format(new Date(session.timestamp), "MMM d, h:mm a")}
                      {session.rpe ? ` · RPE ${session.rpe}` : ''}
                    </Typography>
                    {session.avgHeartRate && (
                      <Typography sx={{ fontSize: '0.7rem', color: '#ff4d6d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                        <FavoriteIcon sx={{ fontSize: '0.75rem' }} /> Avg {session.avgHeartRate} bpm {session.maxHeartRate ? `(Max ${session.maxHeartRate})` : ''}
                      </Typography>
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ textAlign: 'right', mr: 0.5 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: zoneInfo.color }}>
                      {session.duration}m
                    </Typography>
                    <Chip
                      label={normZone}
                      size="small"
                      sx={{
                        fontSize: '0.6rem', height: 18, fontWeight: 700,
                        bgcolor: `${zoneInfo.color}22`,
                        color: zoneInfo.color,
                      }}
                    />
                  </Box>
                  <IconButton 
                    size="small" 
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(session._id); }} 
                    sx={{ opacity: 0.4, '&:hover': { opacity: 1, color: '#ff4d6d' } }}
                  >
                    <DeleteIcon sx={{ fontSize: '0.85rem' }} />
                  </IconButton>
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}

      {/* Log / Edit Dialog */}
      <Dialog open={open} onClose={() => { setOpen(false); setEditSession(null); }} fullWidth maxWidth="sm">
        <DialogTitle sx={{ pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            {editSession ? 'Edit Session ✏️' : 'Log Cardio 🏃'}
          </Typography>
          <IconButton onClick={() => { setOpen(false); setEditSession(null); }} size="small"><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <CardioForm form={form} onChange={setForm} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
          <Button onClick={() => { setOpen(false); setEditSession(null); }} sx={{ color: 'text.secondary' }}>Cancel</Button>
          <Button
            variant="contained" onClick={handleSubmit}
            disabled={!form.duration}
            sx={{
              flex: 1, py: 1.5,
              background: 'linear-gradient(135deg, #00e096 0%, #00a860 100%)',
              color: '#0d0d0f',
            }}
          >
            {editSession ? 'Update ✅' : 'Save Cardio ✅'}
          </Button>
        </DialogActions>
      </Dialog>

      <GoalEditDialog
        open={editGoalsOpen}
        zoneGoals={zoneGoals}
        onClose={() => setEditGoalsOpen(false)}
        onSave={(newGoals) => { setZoneGoals(newGoals); setEditGoalsOpen(false); }}
      />

      <Dialog open={!!deleteConfirmId} onClose={() => setDeleteConfirmId(null)} maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800, color: '#ff4d6d' }}>Delete Session?</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>
            Are you sure you want to delete this cardio session?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!successMsg} autoHideDuration={2500} onClose={() => setSuccessMsg('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="success" sx={{ borderRadius: 3, fontWeight: 700 }}>{successMsg}</Alert>
      </Snackbar>
      <Snackbar open={!!errorMsg} autoHideDuration={3000} onClose={() => setErrorMsg('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" sx={{ borderRadius: 3, fontWeight: 700 }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
}