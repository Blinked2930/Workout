// Zone maths shared by the server and the app. Zones are split by four upper limits in bpm.

export type HrSeconds = { bpm: number; seconds: number }[];

/** Highest heart rate that still counts as zones 1-4. Anything above is zone 5. */
export const DEFAULT_ZONE_UPPER_BPM = [117, 146, 159, 173];

const ZONE_KEYS = [
  "zone1Minutes", "zone2Minutes", "zone3Minutes", "zone4Minutes", "zone5Minutes",
] as const;

export type ZoneMinutes = { [K in (typeof ZONE_KEYS)[number]]?: number };

export function zoneNumberFromHr(hr: number, upperBpm: number[]): number {
  const index = upperBpm.findIndex((upper) => hr <= upper);
  return index === -1 ? 5 : index + 1;
}

export function zoneLabelFromHr(hr: number | undefined, upperBpm: number[]): string {
  return hr && Number.isFinite(hr) ? `Zone ${zoneNumberFromHr(hr, upperBpm)}` : "Zone 2";
}

export function hasZoneMinutes(zones: ZoneMinutes): boolean {
  return ZONE_KEYS.some((key) => (zones[key] ?? 0) > 0);
}

/**
 * The zone fields to store on a session. Every key is always present, so patching a session with
 * the result also clears zones it no longer reaches.
 */
export function zoneFieldsFromHr(
  session: { hrSeconds?: HrSeconds; avgHeartRate?: number },
  upperBpm: number[],
) {
  const seconds = [0, 0, 0, 0, 0];
  for (const entry of session.hrSeconds ?? []) {
    seconds[zoneNumberFromHr(entry.bpm, upperBpm) - 1] += entry.seconds;
  }
  const minutes = seconds.map((s) => Math.round(s / 6) / 10 || undefined);
  const longest = Math.max(...seconds);
  return {
    zone:
      longest > 0
        ? `Zone ${seconds.indexOf(longest) + 1}`
        : zoneLabelFromHr(session.avgHeartRate, upperBpm),
    zone1Minutes: minutes[0],
    zone2Minutes: minutes[1],
    zone3Minutes: minutes[2],
    zone4Minutes: minutes[3],
    zone5Minutes: minutes[4],
  };
}

/** Explains what is wrong with a set of limits, or returns null when they are usable. */
export function zoneLimitsError(upperBpm: number[]): string | null {
  if (upperBpm.length !== 4 || upperBpm.some((bpm) => !Number.isInteger(bpm) || bpm < 40 || bpm > 240)) {
    return "Enter a whole number from 40 to 240 bpm for each zone.";
  }
  if (upperBpm.some((bpm, i) => i > 0 && bpm <= upperBpm[i - 1])) {
    return "Each zone has to end higher than the one before it.";
  }
  return null;
}
