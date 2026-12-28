import { createHmac, randomUUID } from "node:crypto";
import type { Db } from "./db";

export type TrackKind = "pageview" | "event" | "identify";

export type TrackProps = Record<string, string | number | boolean | null>;

export type TrackInput = {
  t: TrackKind;
  n?: string;
  p?: string;
  title?: string;
  r?: string;
  props?: TrackProps;
  traits?: TrackProps;
  email?: string;
  remember?: boolean;
  utm?: { source?: string; medium?: string; campaign?: string };
  screen?: string;
  language?: string;
  timezone?: string;
};

export type ParseResult = { ok: true; value: TrackInput } | { ok: false; error: string };

export type TrackContext = {
  visitorId?: string | null;
  /** The cookieless visitor id for this browser, when an opt-in cookie is present. Used to join a remembered visitor. */
  anonymousVisitorId?: string | null;
  userAgent?: string | null;
  country?: string | null;
  now?: number;
};

export type TrackResult = {
  visitorId: string | null;
  stored: boolean;
  bot?: boolean;
};

function cleanString(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanProps(value: unknown): TrackProps | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: TrackProps = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= 20) break;
    if (!/^[a-zA-Z0-9_.-]{1,40}$/.test(key)) continue;
    if (typeof raw === "string") {
      out[key] = raw.trim().slice(0, 200);
    } else if (typeof raw === "number" && Number.isFinite(raw)) {
      out[key] = raw;
    } else if (typeof raw === "boolean" || raw === null) {
      out[key] = raw;
    } else {
      continue;
    }
    count++;
  }
  return out;
}

export function parseTrackInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Expected a JSON object." };
  const input = raw as Record<string, unknown>;
  const t = input.t;
  if (t !== "pageview" && t !== "event" && t !== "identify") return { ok: false, error: "Unknown event type." };

  const result: TrackInput = { t };
  if (t === "event") {
    const name = cleanString(input.n, 64);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/.test(name)) return { ok: false, error: "Event name is invalid." };
    result.n = name;
  }
  if (t === "identify") {
    if (input.remember === true) {
      result.remember = true;
    } else {
      const email = cleanString(input.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Email is invalid." };
      result.email = email;
    }
  } else {
    const p = cleanString(input.p, 512) || "/";
    if (!p.startsWith("/") || p.startsWith("//")) return { ok: false, error: "Path is invalid." };
    result.p = p;
    result.title = cleanString(input.title, 200);
    result.r = cleanString(input.r, 1024);
    const props = cleanProps(input.props);
    if (props && Object.keys(props).length > 0) result.props = props;
    const traits = cleanProps(input.traits);
    if (traits && Object.keys(traits).length > 0) result.traits = traits;
    if (input.utm && typeof input.utm === "object" && !Array.isArray(input.utm)) {
      const utm = input.utm as Record<string, unknown>;
      const source = cleanString(utm.source, 100);
      const medium = cleanString(utm.medium, 100);
      const campaign = cleanString(utm.campaign, 100);
      if (source || medium || campaign) result.utm = { source, medium, campaign };
    }
  }
  const screen = cleanString(input.screen, 32);
  const language = cleanString(input.language, 32);
  const timezone = cleanString(input.timezone, 64);
  if (screen) result.screen = screen;
  if (language) result.language = language;
  if (timezone) result.timezone = timezone;
  return { ok: true, value: result };
}

export type ParsedUserAgent = { browser: string; os: string; device: string; bot: boolean };

export function parseUserAgent(userAgent: string | null | undefined): ParsedUserAgent {
  const ua = userAgent ?? "";
  const bot = /bot\b|crawler|spider|headless|lighthouse|curl\/|wget\/|python-requests|httpclient/i.test(ua);
  let browser = "Unknown";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua)) browser = "Opera";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/CriOS\//i.test(ua)) browser = "Chrome iOS";
  else if (/Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  let os = "Unknown";
  if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let device = "desktop";
  if (bot) device = "bot";
  else if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) device = "tablet";
  else if (/Mobi|iPhone|Android/i.test(ua)) device = "mobile";

  return { browser, os, device, bot };
}

function validUuid(value: string | null | undefined): boolean {
  return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function deriveUuid(secret: string, purpose: string, value: string): string {
  const hex = createHmac("sha256", secret).update(`${purpose}:${value}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Cookieless visitor id: HMAC of the network address, browser and current UTC month with AUTH_SECRET. The raw
 * address is never stored and the id changes every month, so a visitor cannot be followed across months without
 * opting in to the site's visitor-id cookie.
 */
export function anonymousVisitorId(input: {
  ip?: string | null;
  userAgent?: string | null;
  now?: number;
  secret: string;
}): string {
  const month = new Date(input.now ?? Date.now()).toISOString().slice(0, 7);
  return deriveUuid(input.secret, "anonymous", `${month}|${input.ip ?? ""}|${input.userAgent ?? ""}`);
}

/** The server-side visitor id: derived from the opt-in visitor-id cookie when present, otherwise cookieless. */
export function resolveVisitorId(input: {
  optInVisitorId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  now?: number;
  secret: string;
}): string {
  if (input.optInVisitorId && validUuid(input.optInVisitorId)) {
    return deriveUuid(input.secret, "optin", input.optInVisitorId.toLowerCase());
  }
  return anonymousVisitorId(input);
}

function normalizeCountry(value: string | null | undefined): string {
  const country = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : "";
}

function referrerDomain(referrer: string, selfHost: string): string {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    if (!/^https?:$/.test(url.protocol)) return "";
    const host = url.hostname.toLowerCase();
    if (selfHost && host === selfHost) return "";
    return host;
  } catch {
    return "";
  }
}

type VisitorRow = {
  id: string;
  person_id: string;
  browser: string;
  os: string;
  device: string;
  screen: string;
  language: string;
  timezone: string;
  country: string;
};

function createPersonAndVisitor(db: Db, now: number, meta: ParsedUserAgent, input: TrackInput, country: string, preferredId?: string): VisitorRow {
  const personId = randomUUID();
  const visitorId = preferredId && validUuid(preferredId) ? preferredId : randomUUID();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT INTO person (id, created_at, last_seen) VALUES (?, ?, ?)").run(personId, now, now);
    db.prepare(
      "INSERT INTO visitor (id, person_id, created_at, last_seen, browser, os, device, screen, language, timezone, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(visitorId, personId, now, now, meta.browser, meta.os, meta.device, input.screen ?? "", input.language ?? "", input.timezone ?? "", country);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { id: visitorId, person_id: personId, browser: meta.browser, os: meta.os, device: meta.device, screen: input.screen ?? "", language: input.language ?? "", timezone: input.timezone ?? "", country };
}

function touchVisitor(db: Db, visitor: VisitorRow, now: number, meta: ParsedUserAgent, input: TrackInput, country: string): void {
  const next = {
    browser: meta.browser !== "Unknown" ? meta.browser : visitor.browser,
    os: meta.os !== "Unknown" ? meta.os : visitor.os,
    device: meta.device !== "desktop" || visitor.device === "" ? meta.device : visitor.device,
    screen: input.screen || visitor.screen,
    language: input.language || visitor.language,
    timezone: input.timezone || visitor.timezone,
    country: country || visitor.country,
  };
  db.prepare(
    "UPDATE visitor SET last_seen = ?, browser = ?, os = ?, device = ?, screen = ?, language = ?, timezone = ?, country = ? WHERE id = ?"
  ).run(now, next.browser, next.os, next.device, next.screen, next.language, next.timezone, next.country, visitor.id);
}

function getVisitor(db: Db, id: string): VisitorRow | undefined {
  return db
    .prepare("SELECT id, person_id, browser, os, device, screen, language, timezone, country FROM visitor WHERE id = ?")
    .get(id) as VisitorRow | undefined;
}

function mergePeople(db: Db, source: string, target: string, now: number): void {
  if (source === target) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    const sourceRow = db.prepare("SELECT created_at, last_seen, stage FROM person WHERE id = ?").get(source) as { created_at: number; last_seen: number; stage: string } | undefined;
    const targetRow = db.prepare("SELECT created_at, last_seen, stage FROM person WHERE id = ?").get(target) as { created_at: number; last_seen: number; stage: string } | undefined;
    if (!sourceRow || !targetRow) {
      db.exec("ROLLBACK");
      return;
    }
    db.prepare("UPDATE visitor SET person_id = ? WHERE person_id = ?").run(target, source);
    db.prepare("UPDATE person_note SET person_id = ? WHERE person_id = ?").run(target, source);
    const identities = db.prepare("SELECT id, kind, value FROM identity WHERE person_id = ?").all(source) as { id: number; kind: string; value: string }[];
    for (const identity of identities) {
      const conflict = db.prepare("SELECT id FROM identity WHERE kind = ? AND value = ?").get(identity.kind, identity.value) as { id: number } | undefined;
      if (conflict) db.prepare("DELETE FROM identity WHERE id = ?").run(identity.id);
      else db.prepare("UPDATE identity SET person_id = ? WHERE id = ?").run(target, identity.id);
    }
    db.prepare("UPDATE person SET created_at = ?, last_seen = ?, stage = ? WHERE id = ?").run(
      Math.min(sourceRow.created_at, targetRow.created_at),
      Math.max(sourceRow.last_seen, targetRow.last_seen, now),
      targetRow.stage || sourceRow.stage,
      target
    );
    db.prepare("DELETE FROM person WHERE id = ?").run(source);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function mergeRememberedVisitor(db: Db, anonymousId: string, optInId: string, optInWasExisting: boolean, now: number): void {
  if (anonymousId === optInId) return;
  const anon = getVisitor(db, anonymousId);
  const optIn = getVisitor(db, optInId);
  if (!anon || !optIn || anon.person_id === optIn.person_id) return;
  if (optInWasExisting) mergePeople(db, anon.person_id, optIn.person_id, now);
  else mergePeople(db, optIn.person_id, anon.person_id, now);
}

function linkIdentity(db: Db, visitorId: string, kind: string, value: string, now: number): void {
  const visitor = db.prepare("SELECT person_id FROM visitor WHERE id = ?").get(visitorId) as { person_id: string } | undefined;
  if (!visitor) return;
  const existing = db.prepare("SELECT person_id FROM identity WHERE kind = ? AND value = ?").get(kind, value) as { person_id: string } | undefined;
  let target = visitor.person_id;
  if (existing && existing.person_id !== target) {
    mergePeople(db, target, existing.person_id, now);
    target = existing.person_id;
  } else if (!existing) {
    db.prepare("INSERT INTO identity (person_id, kind, value, created_at) VALUES (?, ?, ?, ?)").run(target, kind, value, now);
  }
  db.prepare("UPDATE person SET last_seen = ? WHERE id = ? AND last_seen < ?").run(now, target, now);
}

export type DiscardReason = "bot" | "owner" | "opted-out";

export type Discarded = { bot: number; owner: number; optedOut: number };

const utcDay = (ts: number) => new Date(ts).toISOString().slice(0, 10);

/** Only a tally per UTC day and reason: nothing about who sent the hit or what it was. */
export function countDiscarded(db: Db, reason: DiscardReason, now = Date.now()): void {
  db.prepare("INSERT INTO discarded (day, reason, count) VALUES (?, ?, 1) ON CONFLICT (day, reason) DO UPDATE SET count = count + 1").run(utcDay(now), reason);
}

/**
 * Discarded hits on the UTC days covering a time window. The first day is the one nearest the window's start, so a
 * site-time-zone midnight does not pull in the whole UTC day before it.
 */
export function getDiscarded(db: Db, from: number, to: number): Discarded {
  const last = utcDay(to);
  const nearest = utcDay(from + 12 * 60 * 60 * 1000);
  const rows = db
    .prepare("SELECT reason, SUM(count) AS count FROM discarded WHERE day >= ? AND day <= ? GROUP BY reason")
    .all(nearest < last ? nearest : last, last) as { reason: DiscardReason; count: number }[];
  const total = (reason: DiscardReason) => Number(rows.find((row) => row.reason === reason)?.count ?? 0);
  return { bot: total("bot"), owner: total("owner"), optedOut: total("opted-out") };
}

export function recordTrack(db: Db, input: TrackInput, context: TrackContext = {}): TrackResult {
  const now = context.now ?? Date.now();
  const meta = parseUserAgent(context.userAgent);
  const country = normalizeCountry(context.country);

  const requestedId = validUuid(context.visitorId) ? context.visitorId!.toLowerCase() : null;
  let visitor = requestedId ? getVisitor(db, requestedId) : undefined;
  const visitorWasExisting = !!visitor;

  if (meta.bot) {
    if (input.t !== "identify") countDiscarded(db, "bot", now);
    return { visitorId: visitor?.id ?? null, stored: false, bot: true };
  }

  if (!visitor) {
    visitor = createPersonAndVisitor(db, now, meta, input, country, requestedId ?? undefined);
  } else {
    touchVisitor(db, visitor, now, meta, input, country);
  }

  if (input.t === "identify") {
    if (input.email) linkIdentity(db, visitor.id, "email", input.email.trim().toLowerCase(), now);
    if (input.remember && validUuid(context.anonymousVisitorId) && validUuid(visitor.id)) {
      mergeRememberedVisitor(db, context.anonymousVisitorId!.toLowerCase(), visitor.id, visitorWasExisting, now);
    }
    return { visitorId: visitor.id, stored: false };
  }

  const path = input.p ?? "/";
  const siteHost = (() => {
    try {
      return new URL(process.env.SITE_ORIGIN?.trim() || "http://localhost:3000").hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  // The script strips self-referrers before sending; if a full URL is sent anyway, keep it out.
  const refDomain = referrerDomain(input.r ?? "", siteHost);
  const cleanRefDomain = refDomain && refDomain !== siteHost ? refDomain : "";

  let visitId: string;
  const cutoff = now - 30 * 60 * 1000;
  const recent = db.prepare("SELECT id FROM visit WHERE visitor_id = ? AND last_at >= ? ORDER BY last_at DESC LIMIT 1").get(visitor.id, cutoff) as { id: string } | undefined;
  if (recent) {
    visitId = recent.id;
    db.prepare("UPDATE visit SET last_at = ?, exit_path = ?, pageviews = pageviews + ?, events = events + ? WHERE id = ?").run(
      now,
      path,
      input.t === "pageview" ? 1 : 0,
      input.t === "event" ? 1 : 0,
      visitId
    );
  } else {
    visitId = randomUUID();
    db.prepare(
      "INSERT INTO visit (id, visitor_id, started_at, last_at, entry_path, exit_path, referrer_domain, utm_source, utm_medium, utm_campaign, country, pageviews, events, traits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      visitId,
      visitor.id,
      now,
      now,
      path,
      path,
      cleanRefDomain,
      input.utm?.source ?? "",
      input.utm?.medium ?? "",
      input.utm?.campaign ?? "",
      country || visitor.country,
      input.t === "pageview" ? 1 : 0,
      input.t === "event" ? 1 : 0,
      JSON.stringify(input.traits ?? {})
    );
  }

  db.prepare(
    "INSERT INTO event (visitor_id, visit_id, ts, kind, name, path, title, referrer, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    visitor.id,
    visitId,
    now,
    input.t,
    input.t === "event" ? input.n ?? "" : "",
    path,
    input.title ?? "",
    input.r ?? "",
    JSON.stringify(input.props ?? {})
  );
  db.prepare("UPDATE person SET last_seen = ? WHERE id = ? AND last_seen < ?").run(now, visitor.person_id, now);

  return { visitorId: visitor.id, stored: true };
}
