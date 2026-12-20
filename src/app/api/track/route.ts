import { OWNER_COOKIE, VISITOR_COOKIE, VISITOR_SECONDS, isValidOwnerToken, makeVisitorToken, readVisitorToken } from "@/lib/auth";
import { parseCookieHeader, serializeCookie } from "@/lib/cookies";
import { getDb } from "@/lib/db";
import { cookieDomain, cookieSecure, siteOrigin } from "@/lib/env";
import { parseTrackInput, recordTrack } from "@/lib/tracking";

export const runtime = "nodejs";

type Bucket = { count: number; start: number };
const globalWithBuckets = globalThis as typeof globalThis & { waymarkTrackBuckets?: Map<string, Bucket> };
const buckets = (globalWithBuckets.waymarkTrackBuckets ??= new Map<string, Bucket>());

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return request.headers.get("cf-connecting-ip") || forwarded?.split(",")[0]?.trim() || "local";
}

function rateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > 60_000) {
    buckets.set(key, { count: 1, start: now });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.start > 120_000) buckets.delete(k);
    }
    return false;
  }
  bucket.count++;
  return bucket.count > 120;
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8192) return new Response("payload too large", { status: 413 });

  const origin = request.headers.get("origin");
  if (origin) {
    const allowed = new Set<string>();
    try {
      allowed.add(new URL(siteOrigin()).origin);
      allowed.add(new URL(request.url).origin);
    } catch {
      // ignore malformed config/URL; the default deny below applies
    }
    if (!allowed.has(origin)) return new Response("forbidden origin", { status: 403 });
  }

  const key = clientKey(request);
  if (rateLimited(key)) return new Response("rate limited", { status: 429 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  const parsed = parseTrackInput(raw);
  if (!parsed.ok) return new Response(parsed.error, { status: 400 });

  const cookies = parseCookieHeader(request.headers.get("cookie"));
  if (isValidOwnerToken(cookies[OWNER_COOKIE])) return new Response(null, { status: 204 });

  const result = recordTrack(getDb(), parsed.value, {
    visitorId: readVisitorToken(cookies[VISITOR_COOKIE]),
    userAgent: request.headers.get("user-agent"),
    country: request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country"),
  });

  const headers = new Headers();
  if (result.setVisitorCookie && result.visitorId) {
    const domain = cookieDomain();
    headers.append(
      "Set-Cookie",
      serializeCookie(VISITOR_COOKIE, makeVisitorToken(result.visitorId), {
        maxAge: VISITOR_SECONDS,
        httpOnly: true,
        secure: cookieSecure(),
        sameSite: "Lax",
        domain: domain || undefined,
      })
    );
  }
  return new Response(null, { status: 204, headers });
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
