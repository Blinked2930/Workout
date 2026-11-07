// convex/http.ts
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

// Existing Make.com cardio webhook endpoint
http.route({
  path: "/make-cardio-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    try {
      const body = await request.json();
      const movementType = body.movementType || body.activityType || "Run";
      const duration = parseFloat(body.duration || body.durationMinutes || 0);

      if (!duration || duration <= 0) {
        return new Response(JSON.stringify({ error: "Missing or invalid duration" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const sessionId = await ctx.runMutation(api.cardio.logCardioFromWebhook, {
        externalId: body.externalId ? String(body.externalId) : undefined,
        source: body.source || "make",
        movementType,
        duration,
        distance: body.distance !== undefined ? parseFloat(body.distance) : undefined,
        rpe: body.rpe !== undefined ? parseFloat(body.rpe) : undefined,
        zone: body.zone || "Zone 2",
        notes: body.notes || undefined,
        timestamp: body.timestamp ? new Date(body.timestamp).getTime() : Date.now(),
        avgHeartRate: body.avgHeartRate ? parseFloat(body.avgHeartRate) : undefined,
        maxHeartRate: body.maxHeartRate ? parseFloat(body.maxHeartRate) : undefined,
      });

      return new Response(JSON.stringify({ success: true, id: sessionId }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    } catch (error: any) {
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
  }),
});

// WAHOO API WEBHOOK INGESTION
http.route({
  path: "/wahoo-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    try {
      const body = await request.json();
      const workout = body.workout || body;

      const movementType = workout.workout_type_name || "Bike";
      const duration = Math.round((workout.duration_total_seconds || 0) / 60);

      if (!duration) return new Response(JSON.stringify({ status: "ignored" }), { status: 200 });

      // Determine primary zone based on heart rate thresholds
      const avgHr = workout.heart_rate_avg;
      let zone = "Zone 2";
      if (avgHr > 170) zone = "Zone 5";
      else if (avgHr > 150) zone = "Zone 4";
      else if (avgHr > 135) zone = "Zone 3";

      await ctx.runMutation(api.cardio.logCardioFromWebhook, {
        externalId: String(workout.id || Date.now()),
        source: "wahoo",
        movementType,
        duration,
        distance: workout.distance_meters ? parseFloat((workout.distance_meters * 0.000621371).toFixed(2)) : undefined,
        zone,
        avgHeartRate: avgHr,
        maxHeartRate: workout.heart_rate_max,
        timestamp: workout.starts_at ? new Date(workout.starts_at).getTime() : Date.now(),
      });

      return new Response(JSON.stringify({ success: true }), { status: 200 });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500 });
    }
  }),
});

// WAHOO OAUTH CALLBACK ENDPOINT
http.route({
  path: "/wahoo-auth-callback",
  method: "GET",
  handler: httpAction(async (_, request) => {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    return new Response(
      `<html><body><h2>Wahoo Connected Successfully! Code: ${code}</h2><script>setTimeout(() => window.close(), 2000)</script></body></html>`,
      { headers: { "Content-Type": "text/html" } }
    );
  }),
});

export default http;