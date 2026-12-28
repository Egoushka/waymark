import type { Db } from "./db";
import { getDiscarded, type Discarded } from "./tracking";

export type Overview = {
  days: number;
  totals: { people: number; visits: number; pageviews: number; events: number; bounceRate: number };
  series: { day: string; pageviews: number; people: number }[];
  topPages: { path: string; views: number; people: number }[];
  topSources: { source: string; visits: number }[];
  recent: RecentEvent[];
  live: number;
  /** Hits answered but not stored, counted per UTC day. */
  notCounted: Discarded;
};

export type RecentEvent = {
  id: number;
  ts: number;
  kind: string;
  name: string;
  path: string;
  personId: string;
  email: string;
  props: string;
};

export type PersonSummary = {
  id: string;
  email: string;
  stage: string;
  devices: number;
  visits: number;
  pageviews: number;
  events: number;
  firstSeen: number;
  lastSeen: number;
  country: string;
};

export type PersonDetail = {
  person: { id: string; firstSeen: number; lastSeen: number; stage: string };
  identities: { kind: string; value: string; createdAt: number }[];
  notes: { id: number; body: string; createdAt: number }[];
  visitors: { id: string; browser: string; os: string; device: string; screen: string; language: string; timezone: string; country: string; createdAt: number; lastSeen: number }[];
  visits: { id: string; startedAt: number; lastAt: number; entryPath: string; exitPath: string; referrerDomain: string; utmSource: string; pageviews: number; events: number }[];
  events: (RecentEvent & { visitId: string; title: string; referrer: string; device: string; browser: string; os: string })[];
};

export type EventSummary = {
  name: string;
  count: number;
  people: number;
  lastSeen: number;
};

function dayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function getOverview(db: Db, days: number, now = Date.now()): Overview {
  const safeDays = [7, 30, 90].includes(days) ? days : 30;
  const since = now - safeDays * 24 * 60 * 60 * 1000;

  const totalsRow = db.prepare(`
    SELECT
      COUNT(DISTINCT v.person_id) AS people,
      COUNT(DISTINCT e.visit_id) AS visits,
      SUM(CASE WHEN e.kind = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
      SUM(CASE WHEN e.kind = 'event' THEN 1 ELSE 0 END) AS events
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.ts >= ?
  `).get(since) as { people: number | null; visits: number | null; pageviews: number | null; events: number | null };

  const visitCountRow = db.prepare("SELECT COUNT(*) AS count FROM visit WHERE started_at >= ?").get(since) as { count: number };
  const bouncedRow = db.prepare("SELECT COUNT(*) AS count FROM visit WHERE started_at >= ? AND pageviews <= 1 AND events = 0").get(since) as { count: number };
  const visits = visitCountRow.count;
  const bounceRate = visits > 0 ? Math.round((bouncedRow.count / visits) * 100) : 0;

  const rawSeries = db.prepare(`
    SELECT date(e.ts / 1000, 'unixepoch') AS day,
           SUM(CASE WHEN e.kind = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
           COUNT(DISTINCT v.person_id) AS people
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.ts >= ?
    GROUP BY day
  `).all(since) as { day: string; pageviews: number; people: number }[];
  const byDay = new Map(rawSeries.map((row) => [row.day, row]));
  const series: Overview["series"] = [];
  const today = new Date(now);
  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    const key = date.toISOString().slice(0, 10);
    const row = byDay.get(key);
    series.push({ day: key, pageviews: Number(row?.pageviews ?? 0), people: Number(row?.people ?? 0) });
  }

  const topPages = db.prepare(`
    SELECT e.path AS path, COUNT(*) AS views, COUNT(DISTINCT v.person_id) AS people
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.ts >= ? AND e.kind = 'pageview' AND e.path <> ''
    GROUP BY e.path
    ORDER BY views DESC
    LIMIT 8
  `).all(since) as { path: string; views: number; people: number }[];

  const topSources = db.prepare(`
    SELECT CASE WHEN referrer_domain = '' THEN 'Direct' ELSE referrer_domain END AS source, COUNT(*) AS visits
    FROM visit
    WHERE started_at >= ?
    GROUP BY source
    ORDER BY visits DESC
    LIMIT 8
  `).all(since) as { source: string; visits: number }[];

  const recent = db.prepare(`
    SELECT e.id AS id, e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path,
           v.person_id AS personId,
           COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email,
           e.props AS props
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    ORDER BY e.ts DESC
    LIMIT 12
  `).all() as RecentEvent[];

  const liveRow = db.prepare("SELECT COUNT(DISTINCT visitor_id) AS count FROM event WHERE ts >= ?").get(now - 5 * 60 * 1000) as { count: number };

  return {
    days: safeDays,
    notCounted: getDiscarded(db, Date.parse(series[0].day), now),
    totals: {
      people: Number(totalsRow.people ?? 0),
      visits,
      pageviews: Number(totalsRow.pageviews ?? 0),
      events: Number(totalsRow.events ?? 0),
      bounceRate,
    },
    series,
    topPages,
    topSources,
    recent,
    live: liveRow.count,
  };
}

export function getPeople(db: Db, query = ""): PersonSummary[] {
  const like = `%${query.trim().toLowerCase()}%`;
  const rows = db.prepare(`
    SELECT p.id AS id,
           p.created_at AS firstSeen,
           p.last_seen AS lastSeen,
           p.stage AS stage,
           COALESCE((SELECT value FROM identity i WHERE i.person_id = p.id AND i.kind = 'email' LIMIT 1), '') AS email,
           (SELECT COUNT(*) FROM visitor v WHERE v.person_id = p.id) AS devices,
           (SELECT COUNT(*) FROM visit s JOIN visitor v ON v.id = s.visitor_id WHERE v.person_id = p.id) AS visits,
           (SELECT COUNT(*) FROM event e JOIN visitor v ON v.id = e.visitor_id WHERE v.person_id = p.id AND e.kind = 'pageview') AS pageviews,
           (SELECT COUNT(*) FROM event e JOIN visitor v ON v.id = e.visitor_id WHERE v.person_id = p.id AND e.kind = 'event') AS events,
           COALESCE((SELECT country FROM visitor v WHERE v.person_id = p.id AND v.country <> '' ORDER BY v.last_seen DESC LIMIT 1), '') AS country
    FROM person p
    WHERE (? = '' OR p.id LIKE ? OR EXISTS (SELECT 1 FROM identity i WHERE i.person_id = p.id AND i.value LIKE ?))
    ORDER BY p.last_seen DESC
    LIMIT 200
  `).all(like, like, like) as unknown as PersonSummary[];
  return rows.map((row) => ({ ...row, devices: Number(row.devices), visits: Number(row.visits), pageviews: Number(row.pageviews), events: Number(row.events) }));
}

export function getPerson(db: Db, personId: string): PersonDetail | null {
  const personRow = db.prepare("SELECT id, created_at AS firstSeen, last_seen AS lastSeen, stage FROM person WHERE id = ?").get(personId) as { id: string; firstSeen: number; lastSeen: number; stage: string } | undefined;
  if (!personRow) return null;
  const identities = db.prepare("SELECT kind, value, created_at AS createdAt FROM identity WHERE person_id = ? ORDER BY created_at").all(personId) as { kind: string; value: string; createdAt: number }[];
  const notes = db.prepare("SELECT id, body, created_at AS createdAt FROM person_note WHERE person_id = ? ORDER BY created_at DESC, id DESC").all(personId) as { id: number; body: string; createdAt: number }[];
  const visitors = db.prepare(
    "SELECT id, browser, os, device, screen, language, timezone, country, created_at AS createdAt, last_seen AS lastSeen FROM visitor WHERE person_id = ? ORDER BY last_seen DESC"
  ).all(personId) as PersonDetail["visitors"];
  const visits = db.prepare(`
    SELECT s.id AS id, s.started_at AS startedAt, s.last_at AS lastAt, s.entry_path AS entryPath, s.exit_path AS exitPath,
           s.referrer_domain AS referrerDomain, s.utm_source AS utmSource, s.pageviews AS pageviews, s.events AS events
    FROM visit s
    JOIN visitor v ON v.id = s.visitor_id
    WHERE v.person_id = ?
    ORDER BY s.last_at DESC
    LIMIT 50
  `).all(personId) as PersonDetail["visits"];
  const events = db.prepare(`
    SELECT e.id AS id, e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path, e.props AS props,
           e.visit_id AS visitId, e.title AS title, e.referrer AS referrer,
           v.person_id AS personId, v.device AS device, v.browser AS browser, v.os AS os,
           COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE v.person_id = ?
    ORDER BY e.ts DESC
    LIMIT 200
  `).all(personId) as PersonDetail["events"];
  return { person: personRow, identities, notes, visitors, visits, events };
}

export function getEventSummary(db: Db, days = 30, now = Date.now()): { summary: EventSummary[]; recent: RecentEvent[] } {
  const since = now - days * 24 * 60 * 60 * 1000;
  const summary = db.prepare(`
    SELECT e.name AS name, COUNT(*) AS count, COUNT(DISTINCT v.person_id) AS people, MAX(e.ts) AS lastSeen
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.kind = 'event' AND e.ts >= ?
    GROUP BY e.name
    ORDER BY count DESC, name ASC
  `).all(since) as unknown as EventSummary[];
  const recent = db.prepare(`
    SELECT e.id AS id, e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path,
           v.person_id AS personId,
           COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email,
           e.props AS props
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.kind = 'event' AND e.ts >= ?
    ORDER BY e.ts DESC
    LIMIT 100
  `).all(since) as unknown as RecentEvent[];
  return {
    summary: summary.map((row) => ({ ...row, count: Number(row.count), people: Number(row.people), lastSeen: Number(row.lastSeen) })),
    recent,
  };
}

export function parseProps(props: string): Record<string, unknown> {
  try {
    const value = JSON.parse(props);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function personLabel(email: string, id: string): string {
  return email || `Anonymous ${id.slice(0, 8)}`;
}

export { dayKey };
