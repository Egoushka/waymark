// Historical Umami import. Kept free of runtime imports other than node builtins so plain Node can run it from
// scripts/import-umami.mjs inside the container.
import { createHash } from "node:crypto";
import type { Db } from "./db";

type Row = Record<string, unknown>;

export type UmamiExport = {
  sessions: Row[];
  events: Row[];
  eventData: Row[];
  sessionData: Row[];
};

export type UmamiImportOptions = {
  /** Host of the tracked site; referrers from it or its subdomains are internal and dropped. */
  siteHost: string;
  /** Required when the export holds more than one Umami website. */
  websiteId?: string;
  /** Skip everything at or after this time (ms), e.g. when Waymark started recording beside Umami. */
  until?: number;
  /** Without it the whole import runs and is rolled back. */
  apply?: boolean;
};

export type UmamiImportReport = {
  applied: boolean;
  added: { person: number; visitor: number; identity: number; visit: number; event: number };
  pageviews: number;
  customEvents: number;
  alreadyPresent: number;
  duplicateRows: number;
  afterCutoff: number;
  skippedEventTypes: Record<string, number>;
  missingSessions: number;
  identityConflicts: number;
  firstEventAt: string | null;
  lastEventAt: string | null;
};

const TABLES = {
  session: "sessions",
  website_event: "events",
  event_data: "eventData",
  session_data: "sessionData",
} as const;

const COUNTED = ["person", "visitor", "identity", "visit", "event"] as const;

export function parseUmamiExport(text: string): UmamiExport {
  const data: UmamiExport = { sessions: [], events: [], eventData: [], sessionData: [] };
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) continue;
    // Errors name the line only: the rows hold visitor data and must not end up in logs.
    let message: { table?: unknown; row?: unknown };
    try {
      message = JSON.parse(line);
    } catch {
      throw new Error(`Line ${index + 1} is not valid JSON.`);
    }
    if (message?.table === "begin") continue;
    const key = TABLES[message?.table as keyof typeof TABLES];
    if (!key || !message.row || typeof message.row !== "object") {
      throw new Error(`Line ${index + 1} is not a row of a supported Umami table.`);
    }
    data[key].push(message.row as Row);
  }
  if (data.sessions.length === 0 && data.events.length === 0) throw new Error("The export holds no sessions or events.");
  return data;
}

const str = (value: unknown): string => (value === null || value === undefined ? "" : String(value));
const clean = (value: unknown, max: number): string => str(value).trim().slice(0, max);
const present = (value: unknown): boolean => value !== null && value !== undefined && value !== "";

function toMs(value: unknown, what: string): number {
  const text = str(value).trim();
  let ms: number;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const n = Number(text);
    ms = Math.round(n < 1e12 ? n * 1000 : n);
  } else {
    // A timestamp without a zone would be read as local time; Umami stores UTC.
    ms = Date.parse(/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(text) ? text : `${text.replace(" ", "T")}Z`);
  }
  if (!Number.isFinite(ms)) throw new Error(`A ${what} row has no usable created_at.`);
  return ms;
}

// The id scheme is a compatibility contract: rows imported once must be recognised on the next run.
function stableId(purpose: string, value: string): string {
  const hex = createHash("sha256").update(`waymark-umami-import:${purpose}:${value}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function dataValue(row: Row): string | number | boolean | null {
  const type = Number(row.data_type);
  if (type === 2 && present(row.number_value) && Number.isFinite(Number(row.number_value))) return Number(row.number_value);
  if (type === 3 && (row.string_value === "true" || row.string_value === "false")) return row.string_value === "true";
  if (type === 4 && present(row.date_value)) return str(row.date_value);
  if (row.string_value !== null && row.string_value !== undefined) return str(row.string_value);
  if (present(row.number_value)) return Number(row.number_value);
  if (present(row.date_value)) return str(row.date_value);
  return null;
}

/** Group Umami's one-row-per-key data tables into one object per owner id. */
function groupData(rows: Row[], idColumn: string): Map<string, Record<string, unknown>> {
  const entries = new Map<string, [string, unknown][]>();
  for (const row of rows) {
    const id = str(row[idColumn]).trim();
    const key = str(row.data_key);
    if (!id || !key) continue;
    const list = entries.get(id);
    if (list) list.push([key, dataValue(row)]);
    else entries.set(id, [[key, dataValue(row)]]);
  }
  // fromEntries defines own properties, so a key like __proto__ stays data.
  return new Map([...entries].map(([id, list]) => [id, Object.fromEntries(list)]));
}

function eventPath(row: Row, data: Record<string, unknown> | undefined): string {
  let path = str(row.url_path).trim();
  const url = data?.url;
  if (!path && typeof url === "string" && url.trim()) {
    try {
      const parsed = new URL(url);
      path = parsed.pathname + parsed.hash;
    } catch {
      if (url.startsWith("/")) path = url;
    }
  }
  if (!path) return "/";
  return (path.startsWith("/") ? path : `/${path}`).slice(0, 512);
}

function onlyWebsite(data: UmamiExport, websiteId: string | undefined): UmamiExport {
  const ids = new Set([...data.sessions, ...data.events].map((row) => str(row.website_id)).filter(Boolean));
  if (!websiteId) {
    if (ids.size > 1) throw new Error(`The export holds ${ids.size} websites (${[...ids].join(", ")}); pass the website id to import.`);
    return data;
  }
  if (!ids.has(websiteId)) throw new Error("The export holds no rows for that website id.");
  const keep = (rows: Row[]) => rows.filter((row) => str(row.website_id) === websiteId);
  return { sessions: keep(data.sessions), events: keep(data.events), eventData: keep(data.eventData), sessionData: keep(data.sessionData) };
}

export function importUmami(db: Db, source: UmamiExport, options: UmamiImportOptions): UmamiImportReport {
  const siteHost = options.siteHost.trim().toLowerCase();
  if (!siteHost) throw new Error("A site host is required.");
  const until = options.until ?? Number.POSITIVE_INFINITY;
  const data = onlyWebsite(source, options.websiteId);
  const eventData = groupData(data.eventData, "website_event_id");
  const sessionData = groupData(data.sessionData, "session_id");

  const report: UmamiImportReport = {
    applied: options.apply === true,
    added: { person: 0, visitor: 0, identity: 0, visit: 0, event: 0 },
    pageviews: 0,
    customEvents: 0,
    alreadyPresent: 0,
    duplicateRows: 0,
    afterCutoff: 0,
    skippedEventTypes: {},
    missingSessions: 0,
    identityConflicts: 0,
    firstEventAt: null,
    lastEventAt: null,
  };

  const count = () => COUNTED.map((table) => Number((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n));

  db.exec("BEGIN IMMEDIATE");
  try {
    const before = count();
    const q = {
      visitor: db.prepare("SELECT person_id FROM visitor WHERE id = ?"),
      identity: db.prepare("SELECT person_id FROM identity WHERE kind = 'umami_distinct_id' AND value = ?"),
      addPerson: db.prepare("INSERT OR IGNORE INTO person (id, created_at, last_seen, stage) VALUES (?, ?, ?, '')"),
      addIdentity: db.prepare("INSERT OR IGNORE INTO identity (person_id, kind, value, created_at) VALUES (?, 'umami_distinct_id', ?, ?)"),
      addVisitor: db.prepare(
        "INSERT INTO visitor (id, person_id, created_at, last_seen, browser, os, device, screen, language, timezone, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ),
      existing: db.prepare("SELECT ts, kind, name, path FROM event WHERE visitor_id = ?"),
      visit: db.prepare("SELECT 1 FROM visit WHERE id = ?"),
      addVisit: db.prepare(
        "INSERT INTO visit (id, visitor_id, started_at, last_at, entry_path, exit_path, referrer_domain, utm_source, utm_medium, utm_campaign, country, pageviews, events, traits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)"
      ),
      // Assignments read the row as it was before the update, so an incremental export can extend a visit either way.
      growVisit: db.prepare(
        "UPDATE visit SET entry_path = CASE WHEN ?1 < started_at THEN ?2 ELSE entry_path END, exit_path = CASE WHEN ?1 >= last_at THEN ?2 ELSE exit_path END, started_at = MIN(started_at, ?1), last_at = MAX(last_at, ?1), pageviews = pageviews + ?3, events = events + ?4 WHERE id = ?5"
      ),
      addEvent: db.prepare(
        "INSERT INTO event (visitor_id, visit_id, ts, kind, name, path, title, referrer, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ),
      touchVisitor: db.prepare("UPDATE visitor SET created_at = MIN(created_at, ?1), last_seen = MAX(last_seen, ?1) WHERE id = ?2"),
      touchPerson: db.prepare("UPDATE person SET created_at = MIN(created_at, ?1), last_seen = MAX(last_seen, ?1) WHERE id = ?2"),
    };

    type Session = { visitorId: string; personId: string; country: string };
    const sessions = new Map<string, Session>();

    const addSession = (sessionId: string, ms: number, row: Row): Session => {
      const visitorId = stableId("visitor", sessionId);
      const distinctId = str(row.distinct_id).trim();
      const identityValue = distinctId.slice(0, 255);
      const owner = distinctId ? (q.identity.get(identityValue) as { person_id: string } | undefined)?.person_id : undefined;
      // A visitor that is already there keeps its person, which may since have been merged into another.
      const known = (q.visitor.get(visitorId) as { person_id: string } | undefined)?.person_id;
      const personId = known ?? owner ?? stableId("person", distinctId ? `d:${distinctId}` : `s:${sessionId}`);
      const rawCountry = str(row.country).trim();
      const country = /^[A-Za-z]{2}$/.test(rawCountry) ? rawCountry.toUpperCase() : "";
      if (!known) {
        const timezone = sessionData.get(sessionId)?.tz;
        q.addPerson.run(personId, ms, ms);
        q.addVisitor.run(
          visitorId,
          personId,
          ms,
          ms,
          clean(row.browser, 40),
          clean(row.os, 40),
          clean(row.device, 40),
          clean(row.screen, 32),
          clean(row.language, 35),
          typeof timezone === "string" ? clean(timezone, 64) : "",
          country
        );
      }
      if (distinctId) {
        if (owner && owner !== personId) report.identityConflicts++;
        else q.addIdentity.run(personId, identityValue, ms);
      }
      const session = { visitorId, personId, country };
      sessions.set(sessionId, session);
      return session;
    };

    const byTime = (rows: Row[], what: string, idColumn: string) =>
      rows
        .map((row) => ({ row, id: str(row[idColumn]).trim(), ms: toMs(row.created_at, what) }))
        .sort((a, b) => a.ms - b.ms || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    for (const { row, id, ms } of byTime(data.sessions, "session", "session_id")) {
      if (!id) throw new Error("A session row has no session_id.");
      if (ms < until && !sessions.has(id)) addSession(id, ms, row);
    }

    const seenEvents = new Set<string>();
    // Events already stored per visitor, counted so identical twins in one export both survive a re-run.
    const stored = new Map<string, Map<string, number>>();
    const fallbackVisits = new Map<string, { key: string; lastMs: number }>();
    let first = Number.POSITIVE_INFINITY;
    let last = Number.NEGATIVE_INFINITY;

    for (const { row, id: eventId, ms } of byTime(data.events, "website_event", "event_id")) {
      if (eventId) {
        if (seenEvents.has(eventId)) {
          report.duplicateRows++;
          continue;
        }
        seenEvents.add(eventId);
      }
      if (ms >= until) {
        report.afterCutoff++;
        continue;
      }
      const type = Number(row.event_type);
      if (type !== 1 && type !== 2) {
        const label = str(row.event_type);
        report.skippedEventTypes[label] = (report.skippedEventTypes[label] ?? 0) + 1;
        continue;
      }

      const sessionId = str(row.session_id).trim() || `missing:${eventId}`;
      let session = sessions.get(sessionId);
      if (!session) {
        report.missingSessions++;
        session = addSession(sessionId, ms, {});
      }

      let visitKey = str(row.visit_id).trim();
      if (!visitKey) {
        const previous = fallbackVisits.get(sessionId);
        visitKey = previous && ms - previous.lastMs <= 30 * 60 * 1000 ? previous.key : `session:${sessionId}:${ms}`;
        fallbackVisits.set(sessionId, { key: visitKey, lastMs: ms });
      }

      const extra = eventData.get(eventId);
      const kind = type === 1 ? "pageview" : "event";
      const name = type === 1 ? "" : clean(row.event_name, 64) || "umami-event";
      const path = eventPath(row, extra);

      let twins = stored.get(session.visitorId);
      if (!twins) {
        twins = new Map();
        for (const e of q.existing.all(session.visitorId) as { ts: number; kind: string; name: string; path: string }[]) {
          const key = JSON.stringify([Number(e.ts), e.kind, e.name, e.path]);
          twins.set(key, (twins.get(key) ?? 0) + 1);
        }
        stored.set(session.visitorId, twins);
      }
      const key = JSON.stringify([ms, kind, name, path]);
      const left = twins.get(key) ?? 0;
      if (left > 0) {
        twins.set(key, left - 1);
        report.alreadyPresent++;
        continue;
      }

      let domain = str(row.referrer_domain).trim().toLowerCase().replace(/\.$/, "");
      if (domain === siteHost || domain.endsWith(`.${siteHost}`)) domain = "";
      let referrer = "";
      if (domain) {
        const refPath = str(row.referrer_path).trim();
        const query = str(row.referrer_query).trim().replace(/^\?/, "");
        referrer = `https://${domain}${refPath && !refPath.startsWith("/") ? "/" : ""}${refPath}${query ? `?${query}` : ""}`;
      }

      const visitId = stableId("visit", visitKey);
      if (!q.visit.get(visitId)) {
        q.addVisit.run(
          visitId,
          session.visitorId,
          ms,
          ms,
          path,
          path,
          domain.slice(0, 255),
          clean(row.utm_source, 255),
          clean(row.utm_medium, 255),
          clean(row.utm_campaign, 255),
          session.country,
          JSON.stringify(sessionData.get(sessionId) ?? {})
        );
      }
      q.growVisit.run(ms, path, type === 1 ? 1 : 0, type === 2 ? 1 : 0, visitId);
      const props = JSON.stringify(type === 2 ? extra ?? {} : {});
      q.addEvent.run(session.visitorId, visitId, ms, kind, name, path, clean(row.page_title, 500), referrer, props);
      q.touchVisitor.run(ms, session.visitorId);
      q.touchPerson.run(ms, session.personId);
      if (type === 1) report.pageviews++;
      else report.customEvents++;
      first = Math.min(first, ms);
      last = Math.max(last, ms);
    }

    const after = count();
    COUNTED.forEach((table, index) => (report.added[table] = after[index] - before[index]));
    if (Number.isFinite(first)) report.firstEventAt = new Date(first).toISOString();
    if (Number.isFinite(last)) report.lastEventAt = new Date(last).toISOString();
    db.exec(options.apply ? "COMMIT" : "ROLLBACK");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return report;
}
