import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { hasZoneMinutes } from "./lib/heartRateZones";

export const logCardio = mutation({
  args: {
    movementType: v.string(),
    duration: v.number(),
    distance: v.optional(v.number()),
    rpe: v.optional(v.number()),
    zone: v.string(),
    notes: v.optional(v.string()),
    timestamp: v.optional(v.number()),
    externalId: v.optional(v.string()),
    source: v.optional(v.string()),
    avgHeartRate: v.optional(v.number()),
    maxHeartRate: v.optional(v.number()),
    zone1Minutes: v.optional(v.number()),
    zone2Minutes: v.optional(v.number()),
    zone3Minutes: v.optional(v.number()),
    zone4Minutes: v.optional(v.number()),
    zone5Minutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("cardioSessions", {
      timestamp: args.timestamp ?? Date.now(),
      movementType: args.movementType,
      duration: args.duration,
      distance: args.distance,
      rpe: args.rpe,
      zone: args.zone,
      notes: args.notes,
      externalId: args.externalId,
      source: args.source,
      avgHeartRate: args.avgHeartRate,
      maxHeartRate: args.maxHeartRate,
      zone1Minutes: args.zone1Minutes,
      zone2Minutes: args.zone2Minutes,
      zone3Minutes: args.zone3Minutes,
      zone4Minutes: args.zone4Minutes,
      zone5Minutes: args.zone5Minutes,
    });
  },
});

export const logCardioFromWebhook = mutation({
  args: {
    externalId: v.optional(v.string()),
    source: v.optional(v.string()),
    movementType: v.string(),
    duration: v.number(),
    distance: v.optional(v.number()),
    rpe: v.optional(v.number()),
    zone: v.string(),
    notes: v.optional(v.string()),
    timestamp: v.optional(v.number()),
    avgHeartRate: v.optional(v.number()),
    maxHeartRate: v.optional(v.number()),
    zone1Minutes: v.optional(v.number()),
    zone2Minutes: v.optional(v.number()),
    zone3Minutes: v.optional(v.number()),
    zone4Minutes: v.optional(v.number()),
    zone5Minutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (args.externalId) {
      const existing = await ctx.db
        .query("cardioSessions")
        .withIndex("by_externalId", (q) => q.eq("externalId", args.externalId))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, { ...args });
        return existing._id;
      }
    }

    return await ctx.db.insert("cardioSessions", {
      timestamp: args.timestamp ?? Date.now(),
      movementType: args.movementType,
      duration: args.duration,
      distance: args.distance,
      rpe: args.rpe,
      zone: args.zone,
      notes: args.notes,
      externalId: args.externalId,
      source: args.source ?? "make",
      avgHeartRate: args.avgHeartRate,
      maxHeartRate: args.maxHeartRate,
      zone1Minutes: args.zone1Minutes,
      zone2Minutes: args.zone2Minutes,
      zone3Minutes: args.zone3Minutes,
      zone4Minutes: args.zone4Minutes,
      zone5Minutes: args.zone5Minutes,
    });
  },
});

export const updateCardio = mutation({
  args: {
    id: v.id("cardioSessions"),
    movementType: v.string(),
    duration: v.number(),
    distance: v.optional(v.number()),
    rpe: v.optional(v.number()),
    zone: v.string(),
    notes: v.optional(v.string()),
    timestamp: v.optional(v.number()),
    avgHeartRate: v.optional(v.number()),
    maxHeartRate: v.optional(v.number()),
    zone1Minutes: v.optional(v.number()),
    zone2Minutes: v.optional(v.number()),
    zone3Minutes: v.optional(v.number()),
    zone4Minutes: v.optional(v.number()),
    zone5Minutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Cardio session not found");

    // A hand-picked zone or duration replaces the recorded split, which would otherwise win.
    const replacesSplit =
      !hasZoneMinutes(updates) &&
      (updates.zone !== existing.zone || updates.duration !== existing.duration);

    const syncedFields = [
      "movementType", "duration", "distance", "zone", "avgHeartRate", "maxHeartRate", "timestamp",
    ] as const;
    const editsSyncedField =
      existing.source === "wahoo" && syncedFields.some((f) => updates[f] !== existing[f]);

    await ctx.db.patch(id, {
      ...updates,
      timestamp: updates.timestamp ?? existing.timestamp,
      ...(replacesSplit && {
        zone1Minutes: undefined,
        zone2Minutes: undefined,
        zone3Minutes: undefined,
        zone4Minutes: undefined,
        zone5Minutes: undefined,
      }),
      ...(editsSyncedField && { userEdited: true }),
    });
  },
});

export const getCardioSessions = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("cardioSessions")
      .withIndex("by_timestamp")
      .order("desc")
      .collect();
  },
});

export const getThisWeeksCardio = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = new Date().getDay();
    const diff = day === 0 ? 6 : day - 1;
    const startOfWeek = now - (diff * 86400000);
    const monday = new Date(startOfWeek);
    monday.setHours(0, 0, 0, 0);

    return await ctx.db
      .query("cardioSessions")
      .withIndex("by_timestamp")
      .filter(q => q.gte(q.field("timestamp"), monday.getTime()))
      .collect();
  },
});

export const deleteCardio = mutation({
  args: { id: v.id("cardioSessions") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});