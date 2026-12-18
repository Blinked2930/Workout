import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const getExercises = query({
  args: {
    category: v.optional(v.string()),
    subcategory: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let exercises = await ctx.db.query("exercises").collect();

    // Filter out archived exercises so they don't clutter your main views
    exercises = exercises.filter(e => !e.isArchived);

    if (args.category) {
      exercises = exercises.filter(e => e.category === args.category);
    }
    if (args.subcategory) {
      exercises = exercises.filter(e => e.subcategory === args.subcategory);
    }
    return exercises.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const searchExercises = query({
  args: { search: v.string() },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("exercises").collect();
    const lower = args.search.toLowerCase();
    return all
      .filter(e => !e.isArchived) // Hide archived from search
      .filter(e => e.name.toLowerCase().includes(lower))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 20);
  },
});

export const addExercise = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    subcategory: v.optional(v.string()),
    isBodyweight: v.boolean(),
    muscleWeights: v.object({
      chest: v.optional(v.number()),
      shoulders: v.optional(v.number()),
      triceps: v.optional(v.number()),
      back: v.optional(v.number()),
      upperTraps: v.optional(v.number()),
      biceps: v.optional(v.number()),
      glutes: v.optional(v.number()),
      quads: v.optional(v.number()),
      hamstrings: v.optional(v.number()),
      calves: v.optional(v.number()),
      forearms: v.optional(v.number()),
      neck: v.optional(v.number()),
      core: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("exercises")
      .filter(q => q.eq(q.field("name"), args.name))
      .first();

    // If it exists but is archived, we un-archive it instead of making a duplicate
    if (existing) {
      if (existing.isArchived) {
        await ctx.db.patch(existing._id, { isArchived: false, ...args });
      }
      return existing._id;
    }

    return await ctx.db.insert("exercises", { ...args, isArchived: false });
  },
});

export const updateExercise = mutation({
  args: {
    id: v.id("exercises"),
    name: v.string(),
    category: v.string(),
    subcategory: v.optional(v.string()),
    isBodyweight: v.boolean(),
    muscleWeights: v.object({
      chest: v.optional(v.number()),
      shoulders: v.optional(v.number()),
      triceps: v.optional(v.number()),
      back: v.optional(v.number()),
      upperTraps: v.optional(v.number()),
      biceps: v.optional(v.number()),
      glutes: v.optional(v.number()),
      quads: v.optional(v.number()),
      hamstrings: v.optional(v.number()),
      calves: v.optional(v.number()),
      forearms: v.optional(v.number()),
      neck: v.optional(v.number()),
      core: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(id, updates);
  },
});

export const deleteExercise = mutation({
  args: { id: v.id("exercises") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

export const archiveExercise = mutation({
  args: { id: v.id("exercises") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { isArchived: true });
  },
});

// Backfills indirect triceps/biceps weights on Push/Pull exercises that have 0/unset arm weights
export const backfillIndirectArmWeights = mutation({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("exercises").collect();
    let updatedCount = 0;

    for (const ex of all) {
      const weights: Record<string, number> = { ...((ex.muscleWeights as Record<string, number>) ?? {}) };
      const sub = (ex.subcategory ?? '').toLowerCase();
      let changed = false;

      if (ex.category === 'Push' && sub !== 'triceps') {
        const defaultTri = sub === 'chest' || sub === 'shoulders' ? 0.5 : 0.25;
        if ((weights.triceps ?? 0) === 0) {
          weights.triceps = defaultTri;
          changed = true;
        }
      }

      if (ex.category === 'Pull' && sub !== 'biceps') {
        const defaultBi = sub === 'back' ? 0.5 : sub === 'upper traps' ? 0.25 : 0;
        if (defaultBi > 0 && (weights.biceps ?? 0) === 0) {
          weights.biceps = defaultBi;
          changed = true;
        }
      }

      if (changed) {
        await ctx.db.patch(ex._id, { muscleWeights: weights });
        updatedCount++;
      }
    }

    return { updatedCount };
  },
});

// --- ONE-TIME CLEANUP SCRIPT ---
// You can delete this entire function after you run it from the Convex Dashboard!
export const runOneTimeMerge = mutation({
  args: {},
  handler: async (ctx) => {
    const merges = [
      { oldName: "DB Lunge", newName: "Lunge", equipmentType: "Dumbbell" },
      { oldName: "Barbell Lunge", newName: "Lunge", equipmentType: "Barbell" },
      { oldName: "Bodyweight Lunge", newName: "Lunge", equipmentType: "Bodyweight" },
    ];

    for (const m of merges) {
      const setsToUpdate = await ctx.db
        .query("liftSets")
        .withIndex("by_exercise", (q) => q.eq("exerciseName", m.oldName))
        .collect();

      for (const set of setsToUpdate) {
        const calcWeight = m.equipmentType === 'Dumbbell' ? set.weight * 2 : set.weight;
        const effectiveWeight = calcWeight + (set.addedWeight ?? 0);

        const volume = effectiveWeight * set.reps * set.sets;
        const e1rm = effectiveWeight > 0 ? effectiveWeight * (1 + set.reps / 30) : undefined;

        await ctx.db.patch(set._id, {
          exerciseName: m.newName,
          equipmentType: m.equipmentType,
          volume,
          e1rm,
        });
      }

      const oldEx = await ctx.db
        .query("exercises")
        .filter(q => q.eq(q.field("name"), m.oldName))
        .first();

      if (oldEx) {
        await ctx.db.patch(oldEx._id, { isArchived: true });
      }
    }
  }
});