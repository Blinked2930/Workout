import { Decoder, Stream } from "@garmin/fitsdk";
import type { HrSeconds } from "./heartRateZones";

// Devices record about once a second. A longer silence is a pause, not training time.
const MAX_SAMPLE_GAP_MS = 30_000;

/** Reads how long a workout spent at each heart rate from the bytes of its FIT file. */
export function parseFitHeartRate(
  bytes: Uint8Array,
): { hrSeconds: HrSeconds; maxHeartRate?: number } {
  const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  if (!decoder.isFIT()) throw new Error("Not a FIT file");

  const { messages, errors } = decoder.read();
  const samples: { timeMs: number; bpm: number }[] = [];
  for (const record of messages.recordMesgs ?? []) {
    const bpm = Number(record.heartRate);
    if (record.timestamp instanceof Date && bpm > 0) {
      samples.push({ timeMs: record.timestamp.getTime(), bpm });
    }
  }
  if (samples.length === 0 && errors.length > 0) {
    throw new Error(`FIT decode failed: ${errors[0].message}`);
  }

  samples.sort((a, b) => a.timeMs - b.timeMs);
  const msByBpm = new Map<number, number>();
  let maxHeartRate: number | undefined;
  samples.forEach(({ timeMs, bpm }, i) => {
    maxHeartRate = Math.max(maxHeartRate ?? 0, bpm);
    const gap = i + 1 < samples.length ? samples[i + 1].timeMs - timeMs : 0;
    if (gap > 0 && gap <= MAX_SAMPLE_GAP_MS) msByBpm.set(bpm, (msByBpm.get(bpm) ?? 0) + gap);
  });

  const hrSeconds = [...msByBpm]
    .map(([bpm, ms]) => ({ bpm, seconds: Math.round(ms / 1000) }))
    .sort((a, b) => a.bpm - b.bpm);
  return { hrSeconds, maxHeartRate };
}
