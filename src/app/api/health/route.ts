import { getRecordingStatus } from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { isOwnerRequest } from "@/lib/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const base = { ok: true, service: "waymark", version: "0.2.0" };
    if (!(await isOwnerRequest())) return Response.json(base);
    const recording = getRecordingStatus(getDb());
    return Response.json({
      ...base,
      recording: recording.active,
      lastEventAt: recording.lastEventAt,
      eventsToday: recording.eventsToday,
      events24h: recording.events24h,
      timezone: recording.tz,
    });
  } catch {
    return Response.json({ ok: false, service: "waymark", version: "0.2.0" }, { status: 503 });
  }
}
