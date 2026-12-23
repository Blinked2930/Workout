import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { zoneLabelFromHr } from "./lib/heartRateZones";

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
        zone: body.zone || zoneLabelFromHr(parseFloat(body.avgHeartRate)),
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
      const expectedToken = process.env.WAHOO_WEBHOOK_TOKEN;
      if (expectedToken && body?.webhook_token !== expectedToken) {
        return new Response(JSON.stringify({ error: "Invalid webhook token" }), { status: 401 });
      }

      // workout_summary.id is the summary's own id; the workout id is nested below it.
      const workoutId = String(body?.workout_summary?.workout?.id ?? "");
      if (!/^\d+$/.test(workoutId)) {
        return new Response(JSON.stringify({ status: "ignored" }), { status: 200 });
      }

      await ctx.scheduler.runAfter(0, internal.wahoo.importWorkoutInternal, { workoutId });

      return new Response(JSON.stringify({ success: true }), { status: 200 });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500 });
    }
  }),
});

http.route({
  path: "/wahoo-callback",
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

    const redirectUri = `${url.origin}/wahoo-callback`;
    await ctx.runAction(api.wahoo.exchangeCodeForTokens, { code, redirectUri });

    return new Response(
      `<html><body><h2>Wahoo Connected!</h2><script>setTimeout(() => window.close(), 1500)</script></body></html>`,
      { headers: { "Content-Type": "text/html" } }
    );
  }),
});

export default http;