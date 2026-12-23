import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { DEFAULT_ZONE_UPPER_BPM, zoneFieldsFromHr, zoneLimitsError } from "./lib/heartRateZones";

async function getSettings(ctx: QueryCtx) {
  return await ctx.db
    .query("cardioSettings")
    .withIndex("by_key", (q) => q.eq("key", "default"))
    .unique();
}

export async function getZoneUpperBpm(ctx: QueryCtx): Promise<number[]> {
  return (await getSettings(ctx))?.zoneUpperBpm ?? DEFAULT_ZONE_UPPER_BPM;
}

export const get = query({
  args: {},
  returns: v.object({
    zoneUpperBpm: v.array(v.number()),
    zone23Goal: v.number(),
    zone45Goal: v.number(),
  }),
  handler: async (ctx) => {
    const settings = await getSettings(ctx);
    return {
      zoneUpperBpm: settings?.zoneUpperBpm ?? DEFAULT_ZONE_UPPER_BPM,
      zone23Goal: settings?.zone23Goal ?? 150,
      zone45Goal: settings?.zone45Goal ?? 45,
    };
  },
});

export const setGoals = mutation({
  args: { zone23Goal: v.number(), zone45Goal: v.number() },
  returns: v.null(),
  handler: async (ctx, goals) => {
    const settings = await getSettings(ctx);
    if (settings) await ctx.db.patch(settings._id, goals);
    else await ctx.db.insert("cardioSettings", { key: "default", ...goals });
    return null;
  },
});

/** Saves new zone limits and re-splits every Wahoo session the user hasn't corrected by hand. */
export const setZones = mutation({
  args: { zoneUpperBpm: v.array(v.number()) },
  returns: v.object({ updatedSessions: v.number() }),
  handler: async (ctx, { zoneUpperBpm }) => {
    const problem = zoneLimitsError(zoneUpperBpm);
    if (problem) throw new ConvexError(problem);

    const settings = await getSettings(ctx);
    if (settings) await ctx.db.patch(settings._id, { zoneUpperBpm });
    else await ctx.db.insert("cardioSettings", { key: "default", zoneUpperBpm });

    let updatedSessions = 0;
    for await (const session of ctx.db.query("cardioSessions")) {
      const hasHr = session.hrSeconds !== undefined || session.avgHeartRate !== undefined;
      if (session.source !== "wahoo" || session.userEdited || !hasHr) continue;
      await ctx.db.patch(session._id, zoneFieldsFromHr(session, zoneUpperBpm));
      updatedSessions++;
    }
    return { updatedSessions };
  },
});
