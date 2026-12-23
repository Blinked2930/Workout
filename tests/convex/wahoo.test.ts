import { Encoder, Profile } from '@garmin/fitsdk';
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, internal } from '../../convex/_generated/api';
import { parseFitHeartRate } from '../../convex/lib/fit';
import { DEFAULT_ZONE_UPPER_BPM, zoneNumberFromHr } from '../../convex/lib/heartRateZones';
import schema from '../../convex/schema';

const modules = import.meta.glob('../../convex/**/!(*.d).{ts,js}');
const START = new Date('2026-12-18T14:33:42Z');
const FIT_URL = 'https://cdn.example.test/run.fit';

/** Builds a real FIT file with one record a second. `gapAfter` pauses before the next block. */
function fitFile(blocks: { hr: number; minutes: number; gapAfter?: number }[]) {
  const encoder = new Encoder();
  encoder.onMesg(Profile.MesgNum.FILE_ID, {
    type: 'activity', manufacturer: 'wahooFitness', product: 1, timeCreated: START, serialNumber: 1,
  });
  let t = START.getTime();
  for (const { hr, minutes, gapAfter = 0 } of blocks) {
    for (let i = 0; i < minutes * 60; i++, t += 1000) {
      encoder.onMesg(Profile.MesgNum.RECORD, { timestamp: new Date(t), heartRate: hr });
    }
    t += gapAfter * 60_000;
  }
  return encoder.close();
}

const summary = {
  id: 469015631,
  duration_active_accum: '1440.00',
  distance_accum: '2864.00',
  heart_rate_avg: '152.00',
  file: { url: FIT_URL },
};
const workout = { id: 525835019, name: 'Running', starts: START.toISOString(), workout_summary: summary };

let fit: Uint8Array;
let fitStatus: number;
let requests: { url: string; headers: Record<string, string> }[];

beforeEach(() => {
  vi.useFakeTimers();
  fit = fitFile([{ hr: 110, minutes: 4 }, { hr: 140, minutes: 8 }, { hr: 165, minutes: 12 }]);
  fitStatus = 200;
  requests = [];
  vi.stubGlobal('fetch', async (url: string, init?: any) => {
    requests.push({ url, headers: init?.headers ?? {} });
    if (url === FIT_URL) return new Response(fit as any, { status: fitStatus });
    if (url.endsWith('/oauth/token')) {
      return Response.json({ access_token: 'new', refresh_token: 'r2', expires_in: 7200 });
    }
    if (url.includes('/v1/workouts?')) return Response.json({ workouts: [workout] });
    if (url.endsWith(`/v1/workouts/${workout.id}`)) return Response.json(workout);
    return new Response('not found', { status: 404 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function connected(expiresInSeconds = 7200) {
  const t = convexTest(schema, modules);
  await t.mutation(internal.wahoo.upsertConnectionInternal, {
    accessToken: 'old', refreshToken: 'r1', expiresInSeconds,
  });
  return t;
}
const sessions = (t: Awaited<ReturnType<typeof connected>>) => t.query(api.cardio.getCardioSessions, {});
const sendWebhook = (t: Awaited<ReturnType<typeof connected>>, body: object) =>
  t.fetch('/wahoo-webhook', { method: 'POST', body: JSON.stringify(body) });
const webhookBody = {
  event_type: 'workout_summary',
  webhook_token: 'secret',
  user: { id: 1 },
  workout_summary: { ...summary, workout: { id: workout.id, starts: workout.starts, name: 'Running' } },
};

test('zone boundaries', () => {
  expect([117, 118, 146, 147, 159, 160, 173, 174].map((hr) => zoneNumberFromHr(hr, DEFAULT_ZONE_UPPER_BPM))).toEqual([1, 2, 2, 3, 3, 4, 4, 5]);
});

test('FIT time is totalled per heart rate and pauses are not counted', () => {
  const result = parseFitHeartRate(fitFile([
    { hr: 130, minutes: 10, gapAfter: 15 },
    { hr: 180, minutes: 5 },
  ]));
  expect(result).toEqual({
    hrSeconds: [{ bpm: 130, seconds: 599 }, { bpm: 180, seconds: 299 }],
    maxHeartRate: 180,
  });
});

test('a file that is not FIT is rejected', () => {
  expect(() => parseFitHeartRate(new TextEncoder().encode('<html>expired</html>'))).toThrow();
});

test('sync stores the split and does not re-read the FIT file', async () => {
  const t = await connected();
  expect(await t.action(api.wahoo.syncRecentWorkouts, {})).toEqual({ imported: 1, withZones: 1 });
  await t.action(api.wahoo.syncRecentWorkouts, {});

  const [session, ...rest] = await sessions(t);
  expect(rest).toEqual([]);
  expect(session).toMatchObject({
    zone: 'Zone 4', duration: 24, distance: 1.78, maxHeartRate: 165, timestamp: START.getTime(),
    zone1Minutes: 4, zone2Minutes: 8, zone4Minutes: 12,
  });
  const downloads = requests.filter((r) => r.url === FIT_URL);
  expect(downloads).toHaveLength(1);
  expect(downloads[0].headers).not.toHaveProperty('Authorization');
});

test('a failed FIT download still imports, then fills in on the next sync', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await connected();
  fitStatus = 503;
  expect(await t.action(api.wahoo.syncRecentWorkouts, {})).toEqual({ imported: 1, withZones: 0 });
  expect((await sessions(t))[0].zone).toBe('Zone 3');
  fitStatus = 200;
  await t.action(api.wahoo.syncRecentWorkouts, {});
  expect((await sessions(t))[0].zone2Minutes).toBe(8);
});

test('an expiring token is refreshed before use', async () => {
  vi.stubEnv('WAHOO_CLIENT_ID', 'id');
  vi.stubEnv('WAHOO_CLIENT_SECRET', 'secret');
  const t = await connected(60);
  await t.action(api.wahoo.syncRecentWorkouts, {});
  expect(requests.find((r) => r.url.includes('/v1/workouts?'))?.headers.Authorization).toBe('Bearer new');
});

test('webhook and sync share one session, with the real start time', async () => {
  const t = await connected();
  expect((await sendWebhook(t, webhookBody)).status).toBe(200);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  await t.action(api.wahoo.syncRecentWorkouts, {});

  const all = await sessions(t);
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({
    externalId: `wahoo_${workout.id}`, movementType: 'Running', timestamp: START.getTime(), zone4Minutes: 12,
  });
});

test('a webhook for a changed file replaces the old split', async () => {
  const t = await connected();
  await t.action(api.wahoo.syncRecentWorkouts, {});
  fit = fitFile([{ hr: 140, minutes: 20 }]);
  await sendWebhook(t, webhookBody);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const [session] = await sessions(t);
  expect(session).toMatchObject({ zone: 'Zone 2', zone2Minutes: 20 });
  expect(session.zone4Minutes).toBeUndefined();
});

test('webhook rejects a wrong token once one is configured', async () => {
  vi.stubEnv('WAHOO_WEBHOOK_TOKEN', 'secret');
  const t = await connected();
  expect((await sendWebhook(t, { ...webhookBody, webhook_token: 'nope' })).status).toBe(401);
  expect((await sendWebhook(t, webhookBody)).status).toBe(200);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
});

test('editing the zone replaces the split and survives the next sync', async () => {
  const t = await connected();
  await t.action(api.wahoo.syncRecentWorkouts, {});
  const [s] = await sessions(t);
  const form = {
    id: s._id, movementType: s.movementType, duration: s.duration, distance: s.distance,
    avgHeartRate: s.avgHeartRate, maxHeartRate: s.maxHeartRate, timestamp: s.timestamp,
  };

  await t.mutation(api.cardio.updateCardio, { ...form, zone: s.zone, notes: 'easy' });
  expect((await sessions(t))[0]).toMatchObject({ zone4Minutes: 12, notes: 'easy' });
  expect((await sessions(t))[0].userEdited).toBeUndefined();

  await t.mutation(api.cardio.updateCardio, { ...form, zone: 'Zone 2' });
  await t.action(api.wahoo.syncRecentWorkouts, {});
  const [edited] = await sessions(t);
  expect(edited).toMatchObject({ zone: 'Zone 2', userEdited: true });
  expect(edited.zone4Minutes).toBeUndefined();
});

test('new zone limits re-split past sessions and apply to later syncs', async () => {
  const t = await connected();
  await t.action(api.wahoo.syncRecentWorkouts, {});
  const manual = await t.mutation(api.cardio.logCardio, { movementType: 'Run', duration: 30, zone: 'Zone 2' });

  const zoneUpperBpm = [120, 135, 150, 160];
  expect(await t.mutation(api.cardioSettings.setZones, { zoneUpperBpm })).toEqual({ updatedSessions: 1 });
  const split = { zone: 'Zone 5', zone1Minutes: 4, zone3Minutes: 8, zone5Minutes: 12 };
  const find = async (id: string) => (await sessions(t)).find((s) => s._id === id || s.externalId === id);
  const wahooId = `wahoo_${workout.id}`;
  expect(await find(wahooId)).toMatchObject(split);
  expect((await find(wahooId))?.zone2Minutes).toBeUndefined();
  expect((await find(manual))?.zone).toBe('Zone 2');

  await t.action(api.wahoo.syncRecentWorkouts, {});
  expect(await find(wahooId)).toMatchObject(split);
  expect(await find(wahooId)).not.toHaveProperty('hrSeconds');
});

test('zone limits must rise, and goals are saved separately', async () => {
  const t = await connected();
  await expect(t.mutation(api.cardioSettings.setZones, { zoneUpperBpm: [120, 110, 150, 160] })).rejects.toThrow();
  await t.mutation(api.cardioSettings.setGoals, { zone23Goal: 200, zone45Goal: 30 });
  expect(await t.query(api.cardioSettings.get, {})).toEqual({
    zoneUpperBpm: DEFAULT_ZONE_UPPER_BPM, zone23Goal: 200, zone45Goal: 30,
  });
});

test('the Make webhook works out the zone from heart rate when none is sent', async () => {
  const t = await connected();
  const res = await t.fetch('/make-cardio-webhook', {
    method: 'POST', body: JSON.stringify({ duration: 20, avgHeartRate: 165 }),
  });
  expect(res.status).toBe(200);
  expect((await sessions(t))[0].zone).toBe('Zone 4');
});
