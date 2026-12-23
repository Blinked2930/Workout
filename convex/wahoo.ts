import { v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import {
  hasZoneMinutes,
  parseFitHeartRate,
  pickPrimaryZone,
  type ZoneMinutes,
} from "./lib/heartRateZones";

const WAHOO_TOKEN_URL = "https://api.wahooligan.com/oauth/token";
const WAHOO_WORKOUTS_URL = "https://api.wahooligan.com/v1/workouts";
const FETCH_TIMEOUT_MS = 30_000;

function toNumber(value: unknown): number | undefined {
  const n = Number(value);
  return value !== null && value !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
}

export const getConnectionStatus = query({
  args: {},
  handler: async (ctx) => {
    const conn = await ctx.db
      .query("wahooConnections")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .first();
    if (!conn) return { connected: false as const };
    return {
      connected: true as const,
      wahooUserId: conn.wahooUserId,
      expiresAt: conn.expiresAt,
      updatedAt: conn.updatedAt,
    };
  },
});

export const getConnectionInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("wahooConnections")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .first();
  },
});

export const upsertConnectionInternal = internalMutation({
  args: {
    wahooUserId: v.optional(v.string()),
    accessToken: v.string(),
    refreshToken: v.string(),
    expiresInSeconds: v.number(),
    scope: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const expiresAt = now + Math.max(60, args.expiresInSeconds) * 1000;
    const existing = await ctx.db
      .query("wahooConnections")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        wahooUserId: args.wahooUserId ?? existing.wahooUserId,
        accessToken: args.accessToken,
        refreshToken: args.refreshToken,
        expiresAt,
        scope: args.scope ?? existing.scope,
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("wahooConnections", {
      key: "default",
      wahooUserId: args.wahooUserId,
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      expiresAt,
      scope: args.scope,
      updatedAt: now,
    });
  },
});

export const disconnectInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("wahooConnections")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .first();
    if (existing) await ctx.db.delete(existing._id);
  },
});

export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("wahooConnections")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .first();
    if (existing) await ctx.db.delete(existing._id);
    return { ok: true };
  },
});

export const exchangeCodeForTokens = action({
  args: { code: v.string(), redirectUri: v.string() },
  handler: async (ctx, { code, redirectUri }) => {
    const clientId = process.env.WAHOO_CLIENT_ID;
    const clientSecret = process.env.WAHOO_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error("Missing WAHOO_CLIENT_ID or WAHOO_CLIENT_SECRET in Convex env");
    }

    const res = await fetch(WAHOO_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Wahoo token exchange failed (${res.status}): ${text}`);
    }

    const data = await res.json();
    await ctx.runMutation(internal.wahoo.upsertConnectionInternal, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresInSeconds: Number(data.expires_in ?? 7200),
      scope: data.scope,
    });
    return { ok: true };
  },
});

/** Returns a usable access token, refreshing it first if it is about to expire. */
async function getAccessToken(ctx: ActionCtx): Promise<string | null> {
  const conn = await ctx.runQuery(internal.wahoo.getConnectionInternal, {});
  if (!conn) return null;
  if (Date.now() < conn.expiresAt - 5 * 60 * 1000) return conn.accessToken;

  const clientId = process.env.WAHOO_CLIENT_ID;
  const clientSecret = process.env.WAHOO_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Missing WAHOO_CLIENT_ID or WAHOO_CLIENT_SECRET in Convex env");
  }

  const res = await fetch(WAHOO_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: conn.refreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Wahoo refresh failed (${res.status}): ${await res.text()}`);
  }
  const refreshed = await res.json();
  await ctx.runMutation(internal.wahoo.upsertConnectionInternal, {
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token ?? conn.refreshToken,
    expiresInSeconds: Number(refreshed.expires_in ?? 7200),
    scope: refreshed.scope ?? conn.scope,
  });
  return refreshed.access_token;
}

async function wahooGet(url: string, accessToken: string): Promise<any> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Wahoo request failed (${res.status}): ${await res.text()}`);
  }
  return await res.json();
}

/** Downloads a workout's FIT file from Wahoo's CDN, which takes no Authorization header. */
async function fetchFitHeartRate(fileUrl: string) {
  const res = await fetch(fileUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`FIT download failed (${res.status})`);
  return parseFitHeartRate(new Uint8Array(await res.arrayBuffer()));
}

async function importWorkout(
  ctx: ActionCtx,
  accessToken: string,
  workout: any,
  options: { rereadFit: boolean },
): Promise<{ imported: boolean; hasZones: boolean }> {
  let summary = workout?.workout_summary;
  const seconds = toNumber(summary?.duration_active_accum) ?? toNumber(summary?.duration_total_accum);
  const duration = Math.round((seconds ?? 0) / 60);
  if (!workout?.id || !duration) return { imported: false, hasZones: false };

  const externalId = `wahoo_${workout.id}`;
  const existing = await ctx.runQuery(internal.wahoo.getSessionByExternalIdInternal, { externalId });
  const avgHeartRate = toNumber(summary.heart_rate_avg);
  let maxHeartRate = toNumber(summary.heart_rate_max) ?? existing?.maxHeartRate;
  let zones: ZoneMinutes = {
    zone1Minutes: existing?.zone1Minutes,
    zone2Minutes: existing?.zone2Minutes,
    zone3Minutes: existing?.zone3Minutes,
    zone4Minutes: existing?.zone4Minutes,
    zone5Minutes: existing?.zone5Minutes,
  };

  // FIT files are only read once per workout, unless Wahoo tells us the workout changed.
  const needsFit = !existing?.userEdited && (options.rereadFit || !hasZoneMinutes(zones));
  if (needsFit && avgHeartRate) {
    try {
      if (!summary.file?.url) {
        const detail = await wahooGet(`${WAHOO_WORKOUTS_URL}/${workout.id}`, accessToken);
        summary = detail?.workout_summary ?? summary;
      }
      if (summary.file?.url) {
        const fit = await fetchFitHeartRate(summary.file.url);
        if (hasZoneMinutes(fit.zones)) {
          zones = fit.zones;
          maxHeartRate = fit.maxHeartRate ?? maxHeartRate;
        }
      }
    } catch (error) {
      // Still import the workout; it falls back to its average heart rate and is retried next sync.
      console.error(`Could not read zones for Wahoo workout ${workout.id}:`, error);
    }
  }

  const distanceMeters = toNumber(summary.distance_accum);
  const startedAt = workout.starts ? new Date(workout.starts).getTime() : NaN;

  await ctx.runMutation(internal.wahoo.upsertCardioFromWahooInternal, {
    externalId,
    movementType: workout.name || "Other",
    duration,
    distance: distanceMeters ? Number((distanceMeters * 0.000621371).toFixed(2)) : undefined,
    zone: pickPrimaryZone(zones, avgHeartRate),
    avgHeartRate,
    maxHeartRate,
    calories: toNumber(summary.calories_accum),
    ascentMeters: toNumber(summary.ascent_accum),
    avgSpeedMps: toNumber(summary.speed_avg),
    timestamp: Number.isFinite(startedAt) ? startedAt : (existing?.timestamp ?? Date.now()),
    ...zones,
  });
  return { imported: true, hasZones: hasZoneMinutes(zones) };
}

async function runSyncWorkouts(ctx: ActionCtx): Promise<{ imported: number; withZones: number }> {
  const accessToken = await getAccessToken(ctx);
  if (!accessToken) return { imported: 0, withZones: 0 };

  const payload = await wahooGet(`${WAHOO_WORKOUTS_URL}?per_page=15`, accessToken);
  const workouts: any[] = Array.isArray(payload?.workouts) ? payload.workouts : [];
  let imported = 0;
  let withZones = 0;
  for (const workout of workouts) {
    const result = await importWorkout(ctx, accessToken, workout, { rereadFit: false });
    if (result.imported) imported++;
    if (result.hasZones) withZones++;
  }
  return { imported, withZones };
}

export const syncRecentWorkouts = action({
  args: {},
  handler: async (ctx): Promise<{ imported: number; withZones: number }> => {
    const conn = await ctx.runQuery(internal.wahoo.getConnectionInternal, {});
    if (!conn) throw new Error("Wahoo is not connected yet.");
    return await runSyncWorkouts(ctx);
  },
});

export const syncRecentWorkoutsInternal = internalAction({
  args: {},
  handler: async (ctx): Promise<{ imported: number; withZones: number }> => {
    return await runSyncWorkouts(ctx);
  },
});

/** Imports one workout after a webhook. Everything is read back from Wahoo, not from the webhook. */
export const importWorkoutInternal = internalAction({
  args: { workoutId: v.string() },
  handler: async (ctx, { workoutId }) => {
    const accessToken = await getAccessToken(ctx);
    if (!accessToken) return;
    const workout = await wahooGet(
      `${WAHOO_WORKOUTS_URL}/${encodeURIComponent(workoutId)}`,
      accessToken,
    );
    await importWorkout(ctx, accessToken, workout, { rereadFit: true });
  },
});

export const getSessionByExternalIdInternal = internalQuery({
  args: { externalId: v.string() },
  handler: async (ctx, { externalId }) => {
    return await ctx.db
      .query("cardioSessions")
      .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
      .first();
  },
});

export const upsertCardioFromWahooInternal = internalMutation({
  args: {
    externalId: v.string(),
    movementType: v.string(),
    duration: v.number(),
    distance: v.optional(v.number()),
    zone: v.string(),
    avgHeartRate: v.optional(v.number()),
    maxHeartRate: v.optional(v.number()),
    calories: v.optional(v.number()),
    ascentMeters: v.optional(v.number()),
    avgSpeedMps: v.optional(v.number()),
    timestamp: v.number(),
    zone1Minutes: v.optional(v.number()),
    zone2Minutes: v.optional(v.number()),
    zone3Minutes: v.optional(v.number()),
    zone4Minutes: v.optional(v.number()),
    zone5Minutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("cardioSessions")
      .withIndex("by_externalId", (q) => q.eq("externalId", args.externalId))
      .first();

    const doc = {
      ...args,
      source: "wahoo",
    };

    if (existing) {
      // The user corrected this session by hand, so a sync must not undo it.
      if (existing.userEdited) return existing._id;
      // A changed FIT file can drop a zone entirely, so clear the ones that are missing.
      await ctx.db.patch(existing._id, {
        ...doc,
        zone1Minutes: args.zone1Minutes,
        zone2Minutes: args.zone2Minutes,
        zone3Minutes: args.zone3Minutes,
        zone4Minutes: args.zone4Minutes,
        zone5Minutes: args.zone5Minutes,
      });
      return existing._id;
    }
    return await ctx.db.insert("cardioSessions", doc);
  },
});
