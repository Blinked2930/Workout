import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";

const http = httpRouter();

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

http.route({
  path: "/wahoo-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    try {
      const body = await request.json();
      const workout = body?.workout || body;
      const summary = workout?.workout_summary || workout;

      const movementType = workout?.name || workout?.workout_type_name || "Bike";
      const seconds = Number(
        summary?.duration_active_accum ??
          workout?.duration_total_seconds ??
          0
      );
      const duration = Math.round(seconds / 60);

      if (!duration) {
        return new Response(JSON.stringify({ status: "ignored" }), { status: 200 });
      }

      const avgHr = Number(summary?.heart_rate_avg ?? workout?.heart_rate_avg ?? 0) || undefined;
      let zone = "Zone 2";
      if (avgHr && avgHr > 170) zone = "Zone 5";
      else if (avgHr && avgHr > 150) zone = "Zone 4";
      else if (avgHr && avgHr > 135) zone = "Zone 3";
      else if (avgHr && avgHr < 115) zone = "Zone 1";

      const rawId = workout?.id ?? summary?.id ?? Date.now();
      const distanceMeters = summary?.distance_accum ?? workout?.distance_meters;

      await ctx.runMutation(internal.wahoo.upsertCardioFromWahooInternal, {
        externalId: `wahoo_${rawId}`,
        movementType,
        duration,
        distance: distanceMeters
          ? Number((Number(distanceMeters) * 0.000621371).toFixed(2))
          : undefined,
        zone,
        avgHeartRate: avgHr,
        maxHeartRate: Number(summary?.heart_rate_max ?? workout?.heart_rate_max ?? 0) || undefined,
        timestamp: workout?.starts
          ? new Date(workout.starts).getTime()
          : workout?.starts_at
            ? new Date(workout.starts_at).getTime()
            : Date.now(),
      });

      return new Response(JSON.stringify({ success: true }), { status: 200 });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500 });
    }
  }),
});

http.route({
  path: "/wahoo-auth-callback",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const error = url.searchParams.get("error");

    if (error || !code) {
      return new Response(
        `<html><body><h2>Wahoo connection failed: ${error ?? "missing code"}</h2></body></html>`,
        { status: 400, headers: { "Content-Type": "text/html" } }
      );
    }

    const redirectUri = `${url.origin}/wahoo-auth-callback`;
    await ctx.runAction(api.wahoo.exchangeCodeForTokens, { code, redirectUri });

    return new Response(
      `<html><body><h2>Wahoo Connected!</h2><script>setTimeout(() => window.close(), 1500)</script></body></html>`,
      { headers: { "Content-Type": "text/html" } }
    );
  }),
});

export default http;