// src/components/ZoneLimitsDialog.tsx
import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { zoneLimitsError } from "../../convex/lib/heartRateZones";

/** Edits where each heart-rate zone ends. Mount it only while open, so it starts from saved values. */
export function ZoneLimitsDialog({ zones, zoneUpperBpm, onClose, onSaved }: {
  zones: { value: string; desc: string; color: string }[];
  zoneUpperBpm: number[];
  onClose: () => void;
  onSaved: (updatedSessions: number) => void;
}) {
  const setZones = useMutation(api.cardioSettings.setZones);
  const [limits, setLimits] = useState(zoneUpperBpm.map(String));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    const next = limits.map(Number);
    const problem = zoneLimitsError(next);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const { updatedSessions } = await setZones({ zoneUpperBpm: next });
      onSaved(updatedSessions);
    } catch (err) {
      console.error(err);
      setError("Your zones couldn't be saved. Check your connection and try again.");
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 800, pb: 0.5 }}>Heart-rate zones</DialogTitle>
      <DialogContent>
        <Typography sx={{ color: "text.secondary", fontSize: "0.88rem", mb: 2 }}>
          Set the highest heart rate in each zone. Saving also re-splits your past Wahoo workouts.
        </Typography>
        {zones.map(({ value, desc, color }, i) => {
          const from = i === 0 ? null : (Number(limits[i - 1]) || 0) + 1;
          return (
            <Box
              key={value}
              sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1, borderTop: i > 0 ? "1px solid rgba(255,255,255,0.06)" : "none" }}
            >
              <Box sx={{ width: 4, height: 32, borderRadius: 1, bgcolor: color, flexShrink: 0 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>{value}</Typography>
                <Typography sx={{ color: "text.secondary", fontSize: "0.76rem" }}>{desc}</Typography>
              </Box>
              <Typography sx={{ color: "text.secondary", fontSize: "0.88rem", fontVariantNumeric: "tabular-nums" }}>
                {from === null ? "up to" : i < 4 ? `${from} to` : `${from} and up`}
              </Typography>
              {i < 4 && (
                <TextField
                  size="small" value={limits[i]}
                  onChange={(e) => setLimits((prev) => prev.map((l, j) => (j === i ? e.target.value.replace(/\D/g, "") : l)))}
                  inputProps={{ inputMode: "numeric", maxLength: 3, "aria-label": `${value} upper limit in bpm` }}
                  sx={{ width: 68, "& input": { textAlign: "center", fontWeight: 700 } }}
                />
              )}
            </Box>
          );
        })}
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} sx={{ color: "text.secondary" }}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving} sx={{ flex: 1 }}>Save zones</Button>
      </DialogActions>
    </Dialog>
  );
}
