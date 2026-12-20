import { OWNER_COOKIE, SESSION_COOKIE } from "@/lib/auth";
import { clearCookie } from "@/lib/cookies";
import { cookieDomain, cookieSecure } from "@/lib/env";

export const runtime = "nodejs";

export async function POST() {
  const headers = new Headers();
  headers.set("Location", "/login");
  headers.append("Set-Cookie", clearCookie(SESSION_COOKIE, { secure: cookieSecure(), sameSite: "Lax" }));
  headers.append("Set-Cookie", clearCookie(OWNER_COOKIE, { secure: cookieSecure(), sameSite: "Lax", domain: cookieDomain() || undefined }));
  return new Response(null, { status: 303, headers });
}
