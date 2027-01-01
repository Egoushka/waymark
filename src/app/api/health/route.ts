import { getRecordingStatus } from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { isOwnerRequest } from "@/lib/session";
import { version } from "@/lib/version";

export const runtime = "nodejs";

export async function GET() {
  try {
    const base = { ok: true, service: "waymark", version };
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
    return Response.json({ ok: false, service: "waymark", version }, { status: 503 });
  }
}
