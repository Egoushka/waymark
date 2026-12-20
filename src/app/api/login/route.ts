import { adminPasswordHash, cookieDomain, cookieSecure } from "@/lib/env";
import {
  OWNER_COOKIE,
  OWNER_SECONDS,
  SESSION_COOKIE,
  SESSION_SECONDS,
  makeOwnerToken,
  makeSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { serializeCookie } from "@/lib/cookies";

export const runtime = "nodejs";

type Bucket = { count: number; start: number };
const globalWithBuckets = globalThis as typeof globalThis & { waymarkLoginBuckets?: Map<string, Bucket> };
const buckets = (globalWithBuckets.waymarkLoginBuckets ??= new Map<string, Bucket>());

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return request.headers.get("cf-connecting-ip") || forwarded?.split(",")[0]?.trim() || "local";
}

function tooMany(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > 5 * 60 * 1000) {
    buckets.set(key, { count: 1, start: now });
    return false;
  }
  bucket.count++;
  return bucket.count > 12;
}

export async function POST(request: Request) {
  const key = clientKey(request);
  if (tooMany(key)) return new Response(null, { status: 303, headers: { Location: "/login?error=2" } });
  let password = "";
  try {
    const form = await request.formData();
    password = String(form.get("password") ?? "");
  } catch {
    return new Response(null, { status: 303, headers: { Location: "/login?error=1" } });
  }
  const stored = adminPasswordHash();
  if (!stored || !password || !verifyPassword(password, stored)) {
    return new Response(null, { status: 303, headers: { Location: "/login?error=1" } });
  }

  const headers = new Headers();
  headers.set("Location", "/");
  headers.append(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, makeSessionToken(), {
      maxAge: SESSION_SECONDS,
      httpOnly: true,
      secure: cookieSecure(),
      sameSite: "Lax",
    })
  );
  const domain = cookieDomain();
  headers.append(
    "Set-Cookie",
    serializeCookie(OWNER_COOKIE, makeOwnerToken(), {
      maxAge: OWNER_SECONDS,
      httpOnly: true,
      secure: cookieSecure(),
      sameSite: "Lax",
      domain: domain || undefined,
    })
  );
  return new Response(null, { status: 303, headers });
}
