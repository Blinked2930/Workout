import { v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

const WAHOO_TOKEN_URL = "https://api.wahooligan.com/oauth/token";
const WAHOO_WORKOUTS_URL = "https://api.wahooligan.com/v1/workouts";

type ZoneMinutes = {
  zone1Minutes?: number;
  zone2Minutes?: number;
  zone3Minutes?: number;
  zone4Minutes?: number;
  zone5Minutes?: number;
};

type FitZoneResult = ZoneMinutes & {
  maxHeartRate?: number;
};

function zoneNumberFromHr(hr: number): 1 | 2 | 3 | 4 | 5 {
  if (hr <= 117) return 1;
  if (hr <= 146) return 2;
  if (hr <= 159) return 3;
  if (hr <= 173) return 4;
  return 5;
}

function zoneLabelFromHr(hr?: number): string {
  if (!hr || !Number.isFinite(hr)) return "Zone 2";
  return `Zone ${zoneNumberFromHr(hr)}`;
}

function toRoundedMinutes(seconds: unknown): number | undefined {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round((n / 60) * 10) / 10;
}

function extractZoneMinutes(workout: any, summary: any): ZoneMinutes {
  const candidates = [
    summary?.heart_rate_zones,
    summary?.zones,
    workout?.heart_rate_zones,
    workout?.zones,
  ].filter(Boolean);

  for (const list of candidates) {
    if (!Array.isArray(list)) continue;
    const out: ZoneMinutes = {};
    for (const item of list) {
      const zoneNum = Number(item?.zone ?? item?.zone_number ?? item?.id);
      const secs =
        item?.duration_seconds ??
        item?.time_in_zone_seconds ??
        item?.seconds ??
        (item?.duration_minutes !== undefined ? Number(item.duration_minutes) * 60 : undefined);
      const mins = toRoundedMinutes(secs);
      if (mins === undefined) continue;
      if (zoneNum === 1) out.zone1Minutes = mins;
      else if (zoneNum === 2) out.zone2Minutes = mins;
      else if (zoneNum === 3) out.zone3Minutes = mins;
      else if (zoneNum === 4) out.zone4Minutes = mins;
      else if (zoneNum === 5) out.zone5Minutes = mins;
    }
    if (Object.keys(out).length > 0) return out;
  }

  return {
    zone1Minutes: toRoundedMinutes(summary?.zone_1_seconds ?? summary?.time_in_zone_1),
    zone2Minutes: toRoundedMinutes(summary?.zone_2_seconds ?? summary?.time_in_zone_2),
    zone3Minutes: toRoundedMinutes(summary?.zone_3_seconds ?? summary?.time_in_zone_3),
    zone4Minutes: toRoundedMinutes(summary?.zone_4_seconds ?? summary?.time_in_zone_4),
    zone5Minutes: toRoundedMinutes(summary?.zone_5_seconds ?? summary?.time_in_zone_5),
  };
}

function hasAnyZoneMinutes(zones: ZoneMinutes): boolean {
  return (
    (zones.zone1Minutes ?? 0) +
      (zones.zone2Minutes ?? 0) +
      (zones.zone3Minutes ?? 0) +
      (zones.zone4Minutes ?? 0) +
      (zones.zone5Minutes ?? 0) >
    0
  );
}

function pickPrimaryZone(zones: ZoneMinutes, avgHr?: number): string {
  const entries: Array<[string, number]> = [
    ["Zone 1", zones.zone1Minutes ?? 0],
    ["Zone 2", zones.zone2Minutes ?? 0],
    ["Zone 3", zones.zone3Minutes ?? 0],
    ["Zone 4", zones.zone4Minutes ?? 0],
    ["Zone 5", zones.zone5Minutes ?? 0],
  ];
  const best = entries.reduce((acc, cur) => (cur[1] > acc[1] ? cur : acc), ["", 0]);
  if (best[1] > 0) return best[0];
  return zoneLabelFromHr(avgHr);
}

async function parseFitZonesFromUrl(fileUrl: string, accessToken: string): Promise<FitZoneResult | null> {
  // Install `@garmin/fitsdk` and wire `Decoder` + `Stream` here once `package.json` is confirmed.
  // Keep this helper returning `null` until the FIT parser dependency is installed so deploys stay green.
  void fileUrl;
  void accessToken;
  return null;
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

async function runSyncWorkouts(ctx: any): Promise<{ imported: number }> {
  const conn = await ctx.runQuery(internal.wahoo.getConnectionInternal, {});
  if (!conn) return { imported: 0 };

  const clientId = process.env.WAHOO_CLIENT_ID;
  const clientSecret = process.env.WAHOO_CLIENT_SECRET;
  let accessToken = conn.accessToken;

  if (Date.now() >= conn.expiresAt - 5 * 60 * 1000 && clientId && clientSecret) {
    const refreshRes = await fetch(WAHOO_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: conn.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!refreshRes.ok) {
      throw new Error(`Wahoo refresh failed (${refreshRes.status})`);
    }
    const refreshed = await refreshRes.json();
    accessToken = refreshed.access_token;
    await ctx.runMutation(internal.wahoo.upsertConnectionInternal, {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? conn.refreshToken,
      expiresInSeconds: Number(refreshed.expires_in ?? 7200),
      scope: refreshed.scope ?? conn.scope,
    });
  }

  const res = await fetch(`${WAHOO_WORKOUTS_URL}?per_page=15`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Wahoo workouts fetch failed (${res.status}): ${text}`);
  }

  const payload = await res.json();
  const workouts: any[] = Array.isArray(payload?.workouts) ? payload.workouts : [];
  let imported = 0;

  for (const w of workouts) {
    const summary = w?.workout_summary ?? w;
    const durationMin = Math.round(
      Number(summary?.duration_active_accum ?? summary?.duration_total_accum ?? 0) / 60
    );
    if (!durationMin) continue;

    const avgHr = summary?.heart_rate_avg ? Number(summary.heart_rate_avg) : undefined;
    let zones = extractZoneMinutes(w, summary);
    let maxHeartRate = summary?.heart_rate_max ? Number(summary.heart_rate_max) : undefined;

    if (!hasAnyZoneMinutes(zones) && summary?.file?.url) {
      const fitZones = await parseFitZonesFromUrl(summary.file.url, accessToken);
      if (fitZones) {
        zones = {
          zone1Minutes: fitZones.zone1Minutes,
          zone2Minutes: fitZones.zone2Minutes,
          zone3Minutes: fitZones.zone3Minutes,
          zone4Minutes: fitZones.zone4Minutes,
          zone5Minutes: fitZones.zone5Minutes,
        };
        if (fitZones.maxHeartRate) maxHeartRate = fitZones.maxHeartRate;
      }
    }

    const zone = pickPrimaryZone(zones, avgHr);

    await ctx.runMutation(internal.wahoo.upsertCardioFromWahooInternal, {
      externalId: `wahoo_${w.id}`,
      movementType: w.name || "Bike",
      duration: durationMin,
      distance: summary?.distance_accum
        ? Number((Number(summary.distance_accum) * 0.000621371).toFixed(2))
        : undefined,
      zone,
      avgHeartRate: avgHr,
      maxHeartRate,
      calories: summary?.calories_accum ? Number(summary.calories_accum) : undefined,
      ascentMeters: summary?.ascent_accum ? Number(summary.ascent_accum) : undefined,
      avgSpeedMps: summary?.speed_avg ? Number(summary.speed_avg) : undefined,
      timestamp: w.starts ? new Date(w.starts).getTime() : Date.now(),
      ...zones,
    });
    imported++;
  }

  return { imported };
}

export const syncRecentWorkouts = action({
  args: {},
  handler: async (ctx) => {
    const conn = await ctx.runQuery(internal.wahoo.getConnectionInternal, {});
    if (!conn) throw new Error("Wahoo is not connected yet.");
    return await runSyncWorkouts(ctx);
  },
});

export const syncRecentWorkoutsInternal = internalAction({
  args: {},
  handler: async (ctx) => {
    return await runSyncWorkouts(ctx);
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
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("cardioSessions", doc);
  },
});