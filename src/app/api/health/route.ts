export const runtime = "nodejs";

export async function GET() {
  return Response.json({ ok: true, service: "waymark", version: "0.1.0" });
}
