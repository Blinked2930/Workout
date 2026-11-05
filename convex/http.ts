import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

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

      const externalId = body.externalId ? String(body.externalId) : undefined;
      const timestamp = body.timestamp ? new Date(body.timestamp).getTime() : Date.now();
      const distance = body.distance !== undefined ? parseFloat(body.distance) : undefined;
      const rpe = body.rpe !== undefined ? parseFloat(body.rpe) : undefined;
      const zone = body.zone || "Zone 2";
      const notes = body.notes || undefined;
      const source = body.source || "make";

      const avgHeartRate = body.avgHeartRate ? parseFloat(body.avgHeartRate) : undefined;
      const maxHeartRate = body.maxHeartRate ? parseFloat(body.maxHeartRate) : undefined;

      const zone1Minutes = body.zone1Minutes !== undefined ? parseFloat(body.zone1Minutes) : undefined;
      const zone2Minutes = body.zone2Minutes !== undefined ? parseFloat(body.zone2Minutes) : undefined;
      const zone3Minutes = body.zone3Minutes !== undefined ? parseFloat(body.zone3Minutes) : undefined;
      const zone4Minutes = body.zone4Minutes !== undefined ? parseFloat(body.zone4Minutes) : undefined;
      const zone5Minutes = body.zone5Minutes !== undefined ? parseFloat(body.zone5Minutes) : undefined;

      const sessionId = await ctx.runMutation(api.cardio.logCardioFromWebhook, {
        externalId,
        source,
        movementType,
        duration,
        distance,
        rpe,
        zone,
        notes,
        timestamp,
        avgHeartRate,
        maxHeartRate,
        zone1Minutes,
        zone2Minutes,
        zone3Minutes,
        zone4Minutes,
        zone5Minutes,
      });

      return new Response(JSON.stringify({ success: true, id: sessionId }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      });
    } catch (error: any) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }),
});

http.route({
  path: "/make-cardio-webhook",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }),
});

export default http;