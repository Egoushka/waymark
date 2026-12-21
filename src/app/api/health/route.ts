import { getRecordingStatus } from "@/lib/analytics";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const recording = getRecordingStatus(getDb());
    return Response.json({
      ok: true,
      service: "waymark",
      version: "0.2.0",
      recording: recording.active,
      lastEventAt: recording.lastEventAt,
      eventsToday: recording.eventsToday,
      events24h: recording.events24h,
      timezone: recording.tz,
    });
  } catch {
    return Response.json({ ok: true, service: "waymark", version: "0.2.0" });
  }
}
