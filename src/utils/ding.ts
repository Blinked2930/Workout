// src/utils/ding.ts

/** Skip a ding that could only sound this long after its timer ended. */
const MAX_LATE_MS = 1500;

/** Overtones of a small bell: frequency ratio, loudness, and ring time in seconds. */
const PARTIALS = [
  { ratio: 1, level: 0.35, decay: 1.4 },
  { ratio: 2.76, level: 0.14, decay: 0.7 },
  { ratio: 5.4, level: 0.06, decay: 0.35 },
];

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx() as AudioContext;
  }
  return ctx;
}

/**
 * Browsers only allow sound that a tap has unlocked, and phones suspend it again
 * in the background, so call this from click handlers before a ding is due.
 */
export function unlockDing() {
  try {
    const audio = getContext();
    if (audio && audio.state !== "running") audio.resume().catch(() => {});
  } catch {
    // Audio is unavailable
  }
}

function strike(audio: AudioContext, at: number, pitch: number) {
  PARTIALS.forEach(({ ratio, level, decay }) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.setValueAtTime(pitch * ratio, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(at);
    osc.stop(at + decay);
  });
}

/** Rings a bell `times` times. */
export async function playDing(times = 1) {
  try {
    const audio = getContext();
    if (!audio) return;
    if (audio.state !== "running") {
      const dueAt = Date.now();
      await audio.resume();
      if (Date.now() - dueAt > MAX_LATE_MS) return;
    }
    for (let i = 0; i < times; i++) strike(audio, audio.currentTime + i * 0.35, 1046.5);
  } catch {
    // Audio is blocked or unavailable
  }
}
