import { scryptSync, timingSafeEqual } from "node:crypto";
import { sign, unsign } from "./signed";

export const SESSION_COOKIE = "wm_session";
export const OWNER_COOKIE = "wm_owner";
export const VISITOR_COOKIE = "wm_vid";

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const OWNER_SECONDS = 365 * 24 * 60 * 60;
export const VISITOR_SECONDS = 13 * 30 * 24 * 60 * 60;

type ScryptParts = { n: number; r: number; p: number; salt: Buffer; key: Buffer };

function parsePasswordHash(stored: string): ScryptParts | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (![n, r, p].every(Number.isFinite) || n <= 1 || r <= 0 || p <= 0) return null;
  try {
    return { n, r, p, salt: Buffer.from(parts[4], "base64url"), key: Buffer.from(parts[5], "base64url") };
  } catch {
    return null;
  }
}

export function verifyPassword(password: string, stored: string): boolean {
  const parsed = parsePasswordHash(stored);
  if (!parsed || parsed.key.length === 0) return false;
  try {
    const derived = scryptSync(password, parsed.salt, parsed.key.length, {
      N: parsed.n,
      r: parsed.r,
      p: parsed.p,
      maxmem: 64 * 1024 * 1024,
    });
    if (derived.length !== parsed.key.length) return false;
    return timingSafeEqual(derived, parsed.key);
  } catch {
    return false;
  }
}

export function makeSessionToken(now = Date.now()): string {
  const expiry = Math.floor(now / 1000) + SESSION_SECONDS;
  return sign(`session:${expiry}`);
}

export function isValidSession(token: string | undefined | null, now = Date.now()): boolean {
  if (!token) return false;
  try {
    const value = unsign(token);
    const match = value ? /^session:(\d+)$/.exec(value) : null;
    return !!match && Number(match[1]) > Math.floor(now / 1000);
  } catch {
    return false;
  }
}

export function makeOwnerToken(): string {
  return sign("owner:1");
}

export function isValidOwnerToken(token: string | undefined | null): boolean {
  if (!token) return false;
  try {
    return unsign(token) === "owner:1";
  } catch {
    return false;
  }
}

export function makeVisitorToken(id: string): string {
  return sign(`visitor:${id}`);
}

export function readVisitorToken(token: string | undefined | null): string | null {
  if (!token) return null;
  try {
    const value = unsign(token);
    const match = value ? /^visitor:([0-9a-f-]{36})$/i.exec(value) : null;
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}
