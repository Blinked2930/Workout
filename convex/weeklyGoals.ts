import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const getWeeklyGoals = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("weeklyGoals").collect();
  },
});

export const seedWeeklyGoals = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("weeklyGoals").collect();
    if (existing.length > 0) return;

    const goals = [
      { muscleGroup: "chest", lowGoal: 8, highGoal: 15 },
      { muscleGroup: "shoulders", lowGoal: 10, highGoal: 20 },
      { muscleGroup: "triceps", lowGoal: 6, highGoal: 10 },
      { muscleGroup: "back", lowGoal: 10, highGoal: 20 },
      { muscleGroup: "upperTraps", lowGoal: 3, highGoal: 10 },
      { muscleGroup: "biceps", lowGoal: 6, highGoal: 10 },
      { muscleGroup: "glutes", lowGoal: 10, highGoal: 20 },
      { muscleGroup: "quads", lowGoal: 10, highGoal: 15 },
      { muscleGroup: "hamstrings", lowGoal: 8, highGoal: 12 },
      { muscleGroup: "calves", lowGoal: 6, highGoal: 10 },
      { muscleGroup: "forearms", lowGoal: 3, highGoal: 8 },
      { muscleGroup: "neck", lowGoal: 3, highGoal: 10 },
      { muscleGroup: "core", lowGoal: 6, highGoal: 10 },
    ];

    for (const goal of goals) {
      await ctx.db.insert("weeklyGoals", goal);
    }
  },
});

export const updateWeeklyGoal = mutation({
  args: {
    muscleGroup: v.string(),
    lowGoal: v.number(),
    highGoal: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("weeklyGoals")
      .withIndex("by_muscle", q => q.eq("muscleGroup", args.muscleGroup))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        lowGoal: args.lowGoal,
        highGoal: args.highGoal,
      });
    } else {
      await ctx.db.insert("weeklyGoals", args);
    }
  },
});