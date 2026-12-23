import { Decoder, Stream } from "@garmin/fitsdk";

export type ZoneMinutes = {
  zone1Minutes?: number;
  zone2Minutes?: number;
  zone3Minutes?: number;
  zone4Minutes?: number;
  zone5Minutes?: number;
};

type HrSample = { timeMs: number; hr: number };

const ZONE_KEYS = [
  "zone1Minutes", "zone2Minutes", "zone3Minutes", "zone4Minutes", "zone5Minutes",
] as const;

// Highest heart rate (bpm) that still counts as zones 1-4. Anything above is zone 5.
const ZONE_UPPER_BPM = [117, 146, 159, 173];

// Devices record about once a second. A longer silence is a pause, not time in a zone.
const MAX_SAMPLE_GAP_MS = 30_000;

export function zoneNumberFromHr(hr: number): number {
  const index = ZONE_UPPER_BPM.findIndex((upper) => hr <= upper);
  return index === -1 ? 5 : index + 1;
}

export function zoneLabelFromHr(hr?: number): string {
  return hr && Number.isFinite(hr) ? `Zone ${zoneNumberFromHr(hr)}` : "Zone 2";
}

export function hasZoneMinutes(zones: ZoneMinutes): boolean {
  return ZONE_KEYS.some((key) => (zones[key] ?? 0) > 0);
}

/** The zone with the most time, or the average heart rate's zone when there is no split. */
export function pickPrimaryZone(zones: ZoneMinutes, avgHr?: number): string {
  if (!hasZoneMinutes(zones)) return zoneLabelFromHr(avgHr);
  const minutes = ZONE_KEYS.map((key) => zones[key] ?? 0);
  return `Zone ${minutes.indexOf(Math.max(...minutes)) + 1}`;
}

export function zoneMinutesFromSamples(samples: HrSample[]): ZoneMinutes {
  const sorted = [...samples].sort((a, b) => a.timeMs - b.timeMs);
  const ms = [0, 0, 0, 0, 0];
  for (let i = 0; i < sorted.length - 1; i++) {
    const gap = sorted[i + 1].timeMs - sorted[i].timeMs;
    if (gap <= MAX_SAMPLE_GAP_MS) ms[zoneNumberFromHr(sorted[i].hr) - 1] += gap;
  }
  const zones: ZoneMinutes = {};
  ZONE_KEYS.forEach((key, i) => {
    const minutes = Math.round(ms[i] / 6000) / 10;
    if (minutes > 0) zones[key] = minutes;
  });
  return zones;
}

export function parseFitHeartRate(
  bytes: Uint8Array,
): { zones: ZoneMinutes; maxHeartRate?: number } {
  const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  if (!decoder.isFIT()) throw new Error("Not a FIT file");

  const { messages, errors } = decoder.read();
  const samples: HrSample[] = [];
  let maxHeartRate: number | undefined;
  for (const record of messages.recordMesgs ?? []) {
    const hr = Number(record.heartRate);
    if (!(record.timestamp instanceof Date) || !(hr > 0)) continue;
    samples.push({ timeMs: record.timestamp.getTime(), hr });
    maxHeartRate = Math.max(maxHeartRate ?? 0, hr);
  }
  if (samples.length === 0 && errors.length > 0) {
    throw new Error(`FIT decode failed: ${errors[0].message}`);
  }
  return { zones: zoneMinutesFromSamples(samples), maxHeartRate };
}
