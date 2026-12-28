import { OWNER_COOKIE, isValidOwnerToken } from "@/lib/auth";
import { parseCookieHeader } from "@/lib/cookies";
import { getDb } from "@/lib/db";
import { authSecret, siteOrigin } from "@/lib/env";
import { anonymousVisitorId, countDiscarded, parseTrackInput, recordTrack, resolveVisitorId } from "@/lib/tracking";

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
  const excluded = isValidOwnerToken(cookies[OWNER_COOKIE])
    ? "owner"
    : cookies["waymark-off"] === "1" || cookies["umami-off"] === "1"
      ? "opted-out"
      : null;
  if (excluded) {
    if (parsed.value.t !== "identify") countDiscarded(getDb(), excluded);
    return new Response(null, { status: 204 });
  }

  const now = Date.now();
  const userAgent = request.headers.get("user-agent") ?? "";
  const optInVisitorId = cookies["visitor-id"];
  const secret = authSecret();
  const visitorId = resolveVisitorId({ optInVisitorId, ip: key, userAgent, now, secret });
  const anonymousId = anonymousVisitorId({ ip: key, userAgent, now, secret });

  recordTrack(getDb(), parsed.value, {
    visitorId,
    anonymousVisitorId: anonymousId,
    userAgent,
    country: request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country"),
    now,
  });

  return new Response(null, { status: 204 });
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
