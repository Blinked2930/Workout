// src/pages/Cardio.tsx
import React, { useState } from 'react';
import {
  Box, Typography, Paper, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Chip, IconButton,
  Snackbar, Alert,
} from '@mui/material';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { DEFAULT_ZONE_UPPER_BPM } from '../../convex/lib/heartRateZones';
import { ZoneLimitsDialog } from '../components/ZoneLimitsDialog';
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
  { value: 'Running', emoji: '🏃' },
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
  { value: 'Zone 1', emoji: '🩶', desc: 'Recovery', color: '#8e8e93' },
  { value: 'Zone 2', emoji: '💚', desc: 'Aerobic Base', color: '#00e096' },
  { value: 'Zone 3', emoji: '💛', desc: 'Tempo / Steady', color: '#ffb800' },
  { value: 'Zone 4', emoji: '🧡', desc: 'Threshold', color: '#ff7b00' },
  { value: 'Zone 5', emoji: '🔴', desc: 'Anaerobic Peak', color: '#ff4d6d' },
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

function GoalEditDialog({ open, zone23Goal, zone45Goal, onClose, onSave }: {
  open: boolean;
  zone23Goal: number;
  zone45Goal: number;
  onClose: () => void;
  onSave: (z23: number, z45: number) => void;
}) {
  const [z23, setZ23] = useState(zone23Goal.toString());
  const [z45, setZ45] = useState(zone45Goal.toString());
  React.useEffect(() => { setZ23(zone23Goal.toString()); setZ45(zone45Goal.toString()); }, [zone23Goal, zone45Goal]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 800 }}>Edit Combined Weekly Goals</Typography>
        <IconButton size="small" onClick={onClose}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField sx={{ mt: 1 }} label="💚+💛 Aerobic Goal (Zone 2 + Zone 3 min/week)" type="number" size="small" fullWidth value={z23} onChange={e => setZ23(e.target.value)} />
        <TextField sx={{ mt: 1 }} label="🧡+🔴 High Intensity Goal (Zone 4 + Zone 5 min/week)" type="number" size="small" fullWidth value={z45} onChange={e => setZ45(e.target.value)} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} sx={{ color: 'text.secondary' }}>Cancel</Button>
        <Button variant="contained" onClick={() => onSave(parseInt(z23) || 0, parseInt(z45) || 0)} sx={{ flex: 1 }}>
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
  const [editZonesOpen, setEditZonesOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const sessions = useQuery(api.cardio.getCardioSessions, {});
  const thisWeek = useQuery(api.cardio.getThisWeeksCardio);
  const settings = useQuery(api.cardioSettings.get);
  const zone23Goal = settings?.zone23Goal ?? 150;
  const zone45Goal = settings?.zone45Goal ?? 45;
  const zoneUpperBpm = settings?.zoneUpperBpm ?? DEFAULT_ZONE_UPPER_BPM;
  const saveGoals = useMutation(api.cardioSettings.setGoals);
  const logCardio = useMutation(api.cardio.logCardio);
  const updateCardio = useMutation(api.cardio.updateCardio);
  const deleteCardio = useMutation(api.cardio.deleteCardio);

  const zoneMinutes: Record<string, number> = {
    'Zone 1': 0, 'Zone 2': 0, 'Zone 3': 0, 'Zone 4': 0, 'Zone 5': 0,
  };

  thisWeek?.forEach((s: any) => {
    const hasZoneSplits =
      (s.zone1Minutes ?? 0) +
        (s.zone2Minutes ?? 0) +
        (s.zone3Minutes ?? 0) +
        (s.zone4Minutes ?? 0) +
        (s.zone5Minutes ?? 0) >
      0;

    if (hasZoneSplits) {
      zoneMinutes['Zone 1'] += s.zone1Minutes ?? 0;
      zoneMinutes['Zone 2'] += s.zone2Minutes ?? 0;
      zoneMinutes['Zone 3'] += s.zone3Minutes ?? 0;
      zoneMinutes['Zone 4'] += s.zone4Minutes ?? 0;
      zoneMinutes['Zone 5'] += s.zone5Minutes ?? 0;
      return;
    }

    const key = s.zone === 'Anaerobic' ? 'Zone 5' : s.zone;
    if (zoneMinutes[key] !== undefined) {
      zoneMinutes[key] += s.duration;
    } else {
      zoneMinutes['Zone 2'] += s.duration;
    }
  });

  const z2Mins = Math.round(zoneMinutes['Zone 2']);
  const z3Mins = Math.round(zoneMinutes['Zone 3']);
  const totalZ23 = z2Mins + z3Mins;

  const z4Mins = Math.round(zoneMinutes['Zone 4']);
  const z5Mins = Math.round(zoneMinutes['Zone 5']);
  const totalZ45 = z4Mins + z5Mins;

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

  const handleSaveGoals = async (z23: number, z45: number) => {
    try {
      await saveGoals({ zone23Goal: z23, zone45Goal: z45 });
      setEditGoalsOpen(false);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to save goals.');
    }
  };

  const zoneRange = (i: number) =>
    i === 0 ? `≤${zoneUpperBpm[0]}` : i === 4 ? `${zoneUpperBpm[3] + 1}+` : `${zoneUpperBpm[i - 1] + 1}–${zoneUpperBpm[i]}`;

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

      {/* COMBINED GOALS SECTION */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Combined Weekly Goals
        </Typography>
        <IconButton size="small" onClick={() => setEditGoalsOpen(true)} sx={{ opacity: 0.6, '&:hover': { opacity: 1, color: '#00d4ff' } }}>
          <EditIcon sx={{ fontSize: '0.9rem' }} />
        </IconButton>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 4 }}>
        {/* Aerobic Base (Z2 + Z3) */}
        <Box sx={{ p: 2, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(0, 224, 150, 0.2)' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontSize: '1.1rem' }}>💚💛</Typography>
              <Typography sx={{ fontWeight: 800, fontSize: '0.92rem' }}>Aerobic Base (Z2 + Z3)</Typography>
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: '#00e096' }}>
              {totalZ23} <Box component="span" sx={{ fontSize: '0.75rem', color: 'text.secondary', fontWeight: 400 }}>/ {zone23Goal} min</Box>
            </Typography>
          </Box>

          <Box sx={{ position: 'relative', height: 8, borderRadius: 0.5, bgcolor: 'rgba(255,255,255,0.06)', overflow: 'hidden', mb: 1.25 }}>
            <Box
              sx={{
                position: 'absolute', left: 0, top: 0, bottom: 0,
                width: `${zone23Goal > 0 ? Math.min((z2Mins / zone23Goal) * 100, 100) : 0}%`,
                bgcolor: '#00e096', transition: 'width 0.4s ease',
              }}
            />
            <Box
              sx={{
                position: 'absolute', top: 0, bottom: 0,
                left: `${zone23Goal > 0 ? Math.min((z2Mins / zone23Goal) * 100, 100) : 0}%`,
                width: `${zone23Goal > 0 ? Math.min((z3Mins / zone23Goal) * 100, 100 - Math.min((z2Mins / zone23Goal) * 100, 100)) : 0}%`,
                bgcolor: '#ffb800', transition: 'all 0.4s ease',
              }}
            />
          </Box>

          <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 0.25 }}>
            <Typography sx={{ fontSize: '0.75rem', color: '#00e096', fontWeight: 700 }}>
              ● Zone 2: <strong>{z2Mins}m</strong>
            </Typography>
            <Typography sx={{ fontSize: '0.75rem', color: '#ffb800', fontWeight: 700 }}>
              ● Zone 3: <strong>{z3Mins}m</strong>
            </Typography>
          </Box>
        </Box>

        {/* High Intensity (Z4 + Z5) */}
        <Box sx={{ p: 2, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255, 77, 109, 0.2)' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontSize: '1.1rem' }}>🧡🔴</Typography>
              <Typography sx={{ fontWeight: 800, fontSize: '0.92rem' }}>High Intensity (Z4 + Z5)</Typography>
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: '#ff4d6d' }}>
              {totalZ45} <Box component="span" sx={{ fontSize: '0.75rem', color: 'text.secondary', fontWeight: 400 }}>/ {zone45Goal} min</Box>
            </Typography>
          </Box>

          <Box sx={{ position: 'relative', height: 8, borderRadius: 0.5, bgcolor: 'rgba(255,255,255,0.06)', overflow: 'hidden', mb: 1.25 }}>
            <Box
              sx={{
                position: 'absolute', left: 0, top: 0, bottom: 0,
                width: `${zone45Goal > 0 ? Math.min((z4Mins / zone45Goal) * 100, 100) : 0}%`,
                bgcolor: '#ff7b00', transition: 'width 0.4s ease',
              }}
            />
            <Box
              sx={{
                position: 'absolute', top: 0, bottom: 0,
                left: `${zone45Goal > 0 ? Math.min((z4Mins / zone45Goal) * 100, 100) : 0}%`,
                width: `${zone45Goal > 0 ? Math.min((z5Mins / zone45Goal) * 100, 100 - Math.min((z4Mins / zone45Goal) * 100, 100)) : 0}%`,
                bgcolor: '#ff4d6d', transition: 'all 0.4s ease',
              }}
            />
          </Box>

          <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 0.25 }}>
            <Typography sx={{ fontSize: '0.75rem', color: '#ff7b00', fontWeight: 700 }}>
              ● Zone 4: <strong>{z4Mins}m</strong>
            </Typography>
            <Typography sx={{ fontSize: '0.75rem', color: '#ff4d6d', fontWeight: 700 }}>
              ● Zone 5: <strong>{z5Mins}m</strong>
            </Typography>
          </Box>
        </Box>
      </Box>

      {/* INDIVIDUAL ZONES BREAKDOWN */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Individual Zone Breakdown
        </Typography>
        <Button size="small" disabled={!settings} onClick={() => setEditZonesOpen(true)} sx={{ fontSize: '0.8rem' }}>
          Edit zones
        </Button>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 1, mb: 4 }}>
        {ZONES.map(({ value, emoji, color }, i) => (
          <Box key={value} sx={{ p: 1.1, borderRadius: 0.75, textAlign: 'center', bgcolor: `${color}0D`, border: `1px solid ${color}33` }}>
            <Typography sx={{ fontSize: '1.15rem', mb: 0.2 }}>{emoji}</Typography>
            <Typography sx={{ fontWeight: 800, fontSize: '0.95rem', color }}>{Math.round(zoneMinutes[value] || 0)}m</Typography>
            <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', fontWeight: 700 }}>{value}</Typography>
            <Typography sx={{ fontSize: '0.65rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>{zoneRange(i)}</Typography>
          </Box>
        ))}
      </Box>

      {/* RECENT SESSIONS */}
      <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.1em', mb: 1.5 }}>
        Recent Sessions
      </Typography>

      {sessions?.length === 0 ? (
        <Box sx={{ p: 3, borderRadius: 1, textAlign: 'center', bgcolor: 'transparent', border: '1px dashed rgba(255,255,255,0.1)' }}>
          <Typography sx={{ fontSize: '1.5rem', mb: 1 }}>🏃</Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>No cardio logged yet. Get moving!</Typography>
        </Box>
      ) : (
        <Box sx={{ border: '1px solid rgba(255,255,255,0.07)', borderRadius: 1, overflow: 'hidden', bgcolor: 'rgba(255,255,255,0.02)' }}>
          {sessions?.slice(0, 20).map((session: any, i: number) => {
            const mt = MOVEMENT_TYPES.find(m => m.value === session.movementType);
            const normZone = session.zone === 'Anaerobic' ? 'Zone 5' : session.zone;
            const zoneInfo = ZONES.find(z => z.value === normZone) || ZONES[1];
            const zonePills = [
              session.zone1Minutes ? `Z1 ${Math.round(session.zone1Minutes)}m` : null,
              session.zone2Minutes ? `Z2 ${Math.round(session.zone2Minutes)}m` : null,
              session.zone3Minutes ? `Z3 ${Math.round(session.zone3Minutes)}m` : null,
              session.zone4Minutes ? `Z4 ${Math.round(session.zone4Minutes)}m` : null,
              session.zone5Minutes ? `Z5 ${Math.round(session.zone5Minutes)}m` : null,
            ].filter(Boolean);

            const paceLabel =
              session.avgSpeedMps && session.avgSpeedMps > 0
                ? `${(26.8224 / session.avgSpeedMps).toFixed(1)} min/mi`
                : null;

            return (
              <Box
                key={session._id}
                onClick={() => handleEditOpen(session)}
                sx={{
                  px: 2, py: 1.4, display: 'flex',
                  justifyContent: 'space-between', alignItems: 'center',
                  cursor: 'pointer',
                  borderTop: i > 0 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Typography sx={{ fontSize: '1.3rem' }}>{mt?.emoji ?? '⚡'}</Typography>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        {session.movementType}
                        {session.distance ? ` · ${session.distance} mi` : ''}
                      </Typography>
                      {session.source === 'wahoo' && (
                        <Chip label="Wahoo" size="small" sx={{ height: 18, fontSize: '0.62rem', fontWeight: 800, bgcolor: 'rgba(0,212,255,0.14)', color: '#00d4ff' }} />
                      )}
                    </Box>
                    <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary' }}>
                      {format(new Date(session.timestamp), "MMM d, h:mm a")}
                      {session.rpe ? ` · RPE ${session.rpe}` : ''}
                      {paceLabel ? ` · ${paceLabel}` : ''}
                      {session.calories ? ` · ${Math.round(session.calories)} kcal` : ''}
                      {session.ascentMeters ? ` · ↑ ${Math.round(session.ascentMeters)}m` : ''}
                    </Typography>
                    {session.avgHeartRate && (
                      <Typography sx={{ fontSize: '0.7rem', color: '#ff4d6d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                        <FavoriteIcon sx={{ fontSize: '0.75rem' }} /> Avg {session.avgHeartRate} bpm {session.maxHeartRate ? `(Max ${session.maxHeartRate})` : ''}
                      </Typography>
                    )}
                    {zonePills.length > 0 && (
                      <Typography sx={{ fontSize: '0.68rem', color: 'text.secondary', mt: 0.25 }}>
                        {zonePills.join(' · ')}
                      </Typography>
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ textAlign: 'right', mr: 0.5 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: zoneInfo.color, lineHeight: 1.1 }}>
                      {session.duration}m
                    </Typography>
                    <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, color: zoneInfo.color }}>
                      {normZone}
                    </Typography>
                  </Box>
                  <IconButton
                    size="small"
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(session._id); }}
                    sx={{ opacity: 0.4, '&:hover': { opacity: 1, color: '#ff4d6d' } }}
                  >
                    <DeleteIcon sx={{ fontSize: '0.85rem' }} />
                  </IconButton>
                </Box>
              </Box>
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
        zone23Goal={zone23Goal}
        zone45Goal={zone45Goal}
        onClose={() => setEditGoalsOpen(false)}
        onSave={handleSaveGoals}
      />

      {editZonesOpen && (
        <ZoneLimitsDialog
          zones={ZONES}
          zoneUpperBpm={zoneUpperBpm}
          onClose={() => setEditZonesOpen(false)}
          onSaved={(updated) => {
            setEditZonesOpen(false);
            setSuccessMsg(`Zones saved. ${updated} Wahoo ${updated === 1 ? 'workout' : 'workouts'} re-split.`);
          }}
        />
      )}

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
        <Alert severity="success" sx={{ borderRadius: 1, fontWeight: 700 }}>{successMsg}</Alert>
      </Snackbar>
      <Snackbar open={!!errorMsg} autoHideDuration={3000} onClose={() => setErrorMsg('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" sx={{ borderRadius: 1, fontWeight: 700 }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
}