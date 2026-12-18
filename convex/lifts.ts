import { v } from "convex/values";
import { mutation, query, internalQuery } from "./_generated/server";

const restModeValidator = v.optional(v.union(v.literal("timer"), v.literal("stopwatch")));

export const logSet = mutation({
  args: {
    exerciseName: v.string(),
    category: v.string(),
    subcategory: v.optional(v.string()),
    equipmentType: v.optional(v.string()),
    weight: v.number(),
    addedWeight: v.optional(v.number()),
    reps: v.number(),
    sets: v.number(),
    rir: v.optional(v.number()),
    notes: v.optional(v.string()),
    timestamp: v.optional(v.number()),
    restSeconds: v.optional(v.number()),
    restTargetSeconds: v.optional(v.number()),
    restMode: restModeValidator,
    restInterrupted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const calcWeight = args.equipmentType === "Dumbbell" ? args.weight * 2 : args.weight;
    const effectiveWeight = calcWeight + (args.addedWeight ?? 0);

    const volume = effectiveWeight * args.reps * args.sets;
    const e1rm = effectiveWeight > 0 ? effectiveWeight * (1 + args.reps / 30) : undefined;

    const cleanRestSeconds =
      typeof args.restSeconds === "number" && Number.isFinite(args.restSeconds) && args.restSeconds >= 0
        ? Math.round(args.restSeconds)
        : undefined;

    return await ctx.db.insert("liftSets", {
      timestamp: args.timestamp ?? Date.now(),
      exerciseName: args.exerciseName,
      category: args.category,
      subcategory: args.subcategory,
      equipmentType: args.equipmentType,
      weight: args.weight,
      addedWeight: args.addedWeight,
      reps: args.reps,
      sets: args.sets,
      rir: args.rir,
      notes: args.notes,
      volume,
      e1rm,
      restSeconds: cleanRestSeconds,
      restTargetSeconds: args.restTargetSeconds,
      restMode: args.restMode,
      restInterrupted: args.restInterrupted,
    });
  },
});

export const updateSet = mutation({
  args: {
    id: v.id("liftSets"),
    equipmentType: v.optional(v.string()),
    weight: v.number(),
    reps: v.number(),
    sets: v.number(),
    rir: v.optional(v.number()),
    notes: v.optional(v.string()),
    timestamp: v.optional(v.number()),
    restSeconds: v.optional(v.number()),
    restTargetSeconds: v.optional(v.number()),
    restMode: restModeValidator,
    restInterrupted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;

    const calcWeight = updates.equipmentType === "Dumbbell" ? updates.weight * 2 : updates.weight;
    const effectiveWeight = calcWeight;

    const volume = effectiveWeight * updates.reps * updates.sets;
    const e1rm = effectiveWeight > 0 ? effectiveWeight * (1 + updates.reps / 30) : undefined;

    const cleanRestSeconds =
      typeof updates.restSeconds === "number" && Number.isFinite(updates.restSeconds) && updates.restSeconds >= 0
        ? Math.round(updates.restSeconds)
        : undefined;

    await ctx.db.patch(id, {
      ...updates,
      restSeconds: cleanRestSeconds,
      volume,
      e1rm,
      timestamp: updates.timestamp ?? Date.now(),
    });
  },
});

export const getLifts = query({
  args: {
    exerciseName: v.optional(v.string()),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let lifts = await ctx.db
      .query("liftSets")
      .withIndex("by_timestamp")
      .order("desc")
      .collect();

    if (args.exerciseName) {
      lifts = lifts.filter((l) => l.exerciseName === args.exerciseName);
    }
    if (args.startDate) {
      lifts = lifts.filter((l) => l.timestamp >= args.startDate!);
    }
    if (args.endDate) {
      lifts = lifts.filter((l) => l.timestamp <= args.endDate!);
    }
    return lifts;
  },
});

export const getThisWeeksLifts = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = new Date().getDay();
    const diff = day === 0 ? 6 : day - 1;
    const startOfWeek = now - diff * 86400000;
    const monday = new Date(startOfWeek);
    monday.setHours(0, 0, 0, 0);

    return await ctx.db
      .query("liftSets")
      .withIndex("by_timestamp")
      .filter((q) => q.gte(q.field("timestamp"), monday.getTime()))
      .collect();
  },
});

export const deleteSet = mutation({
  args: { id: v.id("liftSets") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

export const getThisWeeksLiftsInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = new Date().getDay();
    const diff = day === 0 ? 6 : day - 1;
    const startOfWeek = now - diff * 86400000;
    const monday = new Date(startOfWeek);
    monday.setHours(0, 0, 0, 0);

    return await ctx.db
      .query("liftSets")
      .withIndex("by_timestamp")
      .filter((q) => q.gte(q.field("timestamp"), monday.getTime()))
      .collect();
  },
});