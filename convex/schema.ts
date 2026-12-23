import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  exercises: defineTable({
    name: v.string(),
    category: v.string(),
    subcategory: v.optional(v.string()),
    isBodyweight: v.boolean(),
    isArchived: v.optional(v.boolean()),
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
  }).index("by_category", ["category"]),

  liftSets: defineTable({
    timestamp: v.number(),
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
    volume: v.number(),
    e1rm: v.optional(v.number()),
    restSeconds: v.optional(v.number()),
    restTargetSeconds: v.optional(v.number()),
    restMode: v.optional(v.union(v.literal("timer"), v.literal("stopwatch"))),
    restInterrupted: v.optional(v.boolean()),
  })
    .index("by_timestamp", ["timestamp"])
    .index("by_exercise", ["exerciseName"]),

  cardioSessions: defineTable({
    timestamp: v.number(),
    movementType: v.string(),
    duration: v.number(),
    distance: v.optional(v.number()),
    rpe: v.optional(v.number()),
    zone: v.string(),
    notes: v.optional(v.string()),
    externalId: v.optional(v.string()),
    source: v.optional(v.string()),
    avgHeartRate: v.optional(v.number()),
    maxHeartRate: v.optional(v.number()),
    calories: v.optional(v.number()),
    ascentMeters: v.optional(v.number()),
    avgSpeedMps: v.optional(v.number()),
    zone1Minutes: v.optional(v.number()),
    zone2Minutes: v.optional(v.number()),
    zone3Minutes: v.optional(v.number()),
    zone4Minutes: v.optional(v.number()),
    zone5Minutes: v.optional(v.number()),
    userEdited: v.optional(v.boolean()),
    // Seconds spent at each heart rate, kept so zones can be recalculated when the limits change.
    hrSeconds: v.optional(v.array(v.object({ bpm: v.number(), seconds: v.number() }))),
  })
    .index("by_timestamp", ["timestamp"])
    .index("by_zone", ["zone"])
    .index("by_externalId", ["externalId"]),

  cardioSettings: defineTable({
    key: v.string(),
    zoneUpperBpm: v.optional(v.array(v.number())),
    zone23Goal: v.optional(v.number()),
    zone45Goal: v.optional(v.number()),
  }).index("by_key", ["key"]),

  wahooConnections: defineTable({
    key: v.string(),
    wahooUserId: v.optional(v.string()),
    accessToken: v.string(),
    refreshToken: v.string(),
    expiresAt: v.number(),
    scope: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  weeklyGoals: defineTable({
    muscleGroup: v.string(),
    lowGoal: v.number(),
    highGoal: v.number(),
  }).index("by_muscle", ["muscleGroup"]),
});