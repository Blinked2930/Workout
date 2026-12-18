import { v } from "convex/values";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { internal } from "./_generated/api";

const WAHOO_TOKEN_URL = "https://api.wahooligan.com/oauth/token";
const WAHOO_WORKOUTS_URL = "https://api.wahooligan.com/v1/workouts";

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

export const syncRecentWorkouts = action({
  args: {},
  handler: async (ctx) => {
    const conn = await ctx.runQuery(internal.wahoo.getConnectionInternal, {});
    if (!conn) throw new Error("Wahoo is not connected yet.");

    const clientId = process.env.WAHOO_CLIENT_ID;
    const clientSecret = process.env.WAHOO_CLIENT_SECRET;
    let accessToken = conn.accessToken;

    // Refresh only when within 5 minutes of expiry (avoids extra unrevoked tokens)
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
      const durationMin = Math.round(Number(summary?.duration_active_accum ?? summary?.duration_total_accum ?? 0) / 60);
      if (!durationMin) continue;

      const avgHr = summary?.heart_rate_avg ? Number(summary.heart_rate_avg) : undefined;
      let zone = "Zone 2";
      if (avgHr && avgHr > 170) zone = "Zone 5";
      else if (avgHr && avgHr > 150) zone = "Zone 4";
      else if (avgHr && avgHr > 135) zone = "Zone 3";
      else if (avgHr && avgHr < 115) zone = "Zone 1";

      await ctx.runMutation(internal.wahoo.upsertCardioFromWahooInternal, {
        externalId: `wahoo_${w.id}`,
        movementType: w.name || "Bike",
        duration: durationMin,
        distance: summary?.distance_accum
          ? Number((Number(summary.distance_accum) * 0.000621371).toFixed(2))
          : undefined,
        zone,
        avgHeartRate: avgHr,
        maxHeartRate: summary?.heart_rate_max ? Number(summary.heart_rate_max) : undefined,
        timestamp: w.starts ? new Date(w.starts).getTime() : Date.now(),
      });
      imported++;
    }

    return { imported };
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
    timestamp: v.number(),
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