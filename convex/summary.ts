import { action, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";

const SCHEMA_TO_GOAL: Record<string, string> = {
  chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps',
  back: 'Back', upperTraps: 'Upper Traps', biceps: 'Biceps',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
  forearms: 'Forearms', neck: 'Neck', core: 'Core',
};

function getEffectiveWeightsForSummary(ex: any): Record<string, number> {
  const weights: Record<string, number> = { ...(ex?.muscleWeights ?? {}) };
  const sub = (ex?.subcategory ?? '').toLowerCase();

  if (ex?.category === 'Push' && sub !== 'triceps' && (weights.triceps ?? 0) === 0) {
    weights.triceps = sub === 'chest' || sub === 'shoulders' ? 0.5 : 0.25;
  }
  if (ex?.category === 'Pull' && sub !== 'biceps' && (weights.biceps ?? 0) === 0) {
    weights.biceps = sub === 'back' ? 0.5 : sub === 'upper traps' ? 0.25 : 0;
  }

  return weights;
}

// 1. The Engine: Calculates volume from Monday and cross-references with Goals
export const getWeeklyBreakdown = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = new Date();
    const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
    now.setHours(0, 0, 0, 0);
    const startOfWeekTimestamp = now.getTime() - (dayOfWeek - 1) * 24 * 60 * 60 * 1000;

    const lifts = await ctx.db
      .query("liftSets")
      .filter((q) => q.gte(q.field("timestamp"), startOfWeekTimestamp))
      .collect();

    const exercises = await ctx.db.query("exercises").collect();
    const weeklyGoals = await ctx.db.query("weeklyGoals").collect();

    const exerciseMuscleMap: Record<string, Record<string, number>> = {};
    for (const ex of exercises) {
      exerciseMuscleMap[ex.name] = getEffectiveWeightsForSummary(ex);
    }

    const rawMuscleSetMap: Record<string, number> = {};
    let totalSets = 0;
    let totalVolume = 0;

    for (const lift of lifts) {
      totalSets += lift.sets;
      totalVolume += lift.volume || 0;

      const weights = exerciseMuscleMap[lift.exerciseName] ?? {};
      for (const [schemaKey, w] of Object.entries(weights)) {
        if ((w as number) > 0) {
          rawMuscleSetMap[schemaKey] = (rawMuscleSetMap[schemaKey] ?? 0) + lift.sets * (w as number);
        }
      }
    }

    const detailedBreakdown: Record<string, { sets: number, target: string, status: string }> = {};

    for (const [schemaKey, displayKey] of Object.entries(SCHEMA_TO_GOAL)) {
      const actualSets = rawMuscleSetMap[schemaKey] || 0;
      const goal = weeklyGoals.find(g => g.muscleGroup === schemaKey);

      let status = "";
      let targetText = "";

      if (goal) {
        targetText = `${goal.lowGoal}-${goal.highGoal}`;
        if (actualSets === 0) status = "⚪ EMPTY";
        else if (actualSets < goal.lowGoal) status = "📉 UNDER";
        else if (actualSets > goal.highGoal) status = "🔥 MAX";
        else status = "✅ OPTIMAL";
      } else {
        targetText = "No target";
        status = actualSets > 0 ? "⚡ UNTRACKED" : "⚪ EMPTY";
      }

      detailedBreakdown[displayKey] = {
        sets: actualSets,
        target: targetText,
        status: status
      };
    }

    return {
      totalSets,
      totalVolume: Math.round(totalVolume),
      totalExercises: new Set(lifts.map(l => l.exerciseName)).size,
      muscleBreakdown: detailedBreakdown
    };
  }
});

// 2. The Sender: Packages it for Make.com and fires the Webhook
export const sendWeeklySummary = action({
  args: {},
  handler: async (ctx) => {
    const cloudUrl = process.env.CONVEX_CLOUD_URL;
    if (cloudUrl?.includes("giddy-anaconda-476")) {
      console.log("Demo environment detected. Skipping weekly summary webhook.");
      return;
    }

    const stats = await ctx.runQuery(internal.summary.getWeeklyBreakdown, {});
    const bd = stats.muscleBreakdown;

    const emailText = Object.entries(bd)
      .filter(([_, data]) => data.sets > 0 || data.target !== "No target")
      .sort((a, b) => b[1].sets - a[1].sets)
      .map(([muscle, data]) => {
        return `<li><b>${muscle}:</b> ${data.sets.toFixed(1)} sets <i>[Goal: ${data.target}]</i> &rarr; ${data.status}</li>`;
      })
      .join("");

    const summaryPayload = {
      totalSets: stats.totalSets,
      totalVolume: stats.totalVolume,
      totalExercises: stats.totalExercises,
      emailFormattedBreakdown: `<ul>${emailText}</ul>`,

      chestSets: bd['Chest']?.sets || 0,
      shouldersSets: bd['Shoulders']?.sets || 0,
      tricepsSets: bd['Triceps']?.sets || 0,
      backSets: bd['Back']?.sets || 0,
      upperTrapsSets: bd['Upper Traps']?.sets || 0,
      bicepsSets: bd['Biceps']?.sets || 0,
      quadsSets: bd['Quads']?.sets || 0,
      hamstringsSets: bd['Hamstrings']?.sets || 0,
      glutesSets: bd['Glutes']?.sets || 0,
      calvesSets: bd['Calves']?.sets || 0,
      coreSets: bd['Core']?.sets || 0,
      forearmsSets: bd['Forearms']?.sets || 0,
      neckSets: bd['Neck']?.sets || 0,

      timestamp: new Date().toISOString().split('T')[0]
    };

    const webhookUrl = process.env.WEBHOOK_URL;
    if (!webhookUrl) {
      console.warn("No WEBHOOK_URL environment variable set.");
      return;
    }

    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(summaryPayload),
      });
      console.log("Detailed Weekly summary webhook sent successfully.");
    } catch (error) {
      console.error("Error sending webhook:", error);
    }
  },
});