import type { Db } from "./db";
import { parseProps } from "./queries";

export const RANGE_VALUES = [1, 7, 30, 90, 365] as const;
export type RangeDays = (typeof RANGE_VALUES)[number];

export type SearchParams = Record<string, string | string[] | undefined>;

export function siteTimeZone(): string {
  const raw = process.env.SITE_TIMEZONE?.trim();
  if (!raw) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: raw });
    return raw;
  } catch {
    return "UTC";
  }
}

export function siteTimeZoneLabel(tz = siteTimeZone()): string {
  return tz === "UTC" ? "UTC" : tz.replace(/_/g, " ");
}

export function parseDays(value: unknown): RangeDays {
  const raw = Array.isArray(value) ? value[0] : value;
  const days = Number(raw);
  return (RANGE_VALUES as readonly number[]).includes(days) ? (days as RangeDays) : 30;
}

export function parseFilters(params: SearchParams): AnalyticsFilters {
  const out: AnalyticsFilters = {};
  const path = first(params.path);
  const source = first(params.source);
  const device = first(params.device);
  const browser = first(params.browser);
  const os = first(params.os);
  const country = first(params.country);
  const event = first(params.event);
  const utm = first(params.utm);
  const identified = first(params.identified);
  if (path) out.path = path.slice(0, 512);
  if (source) out.source = source.slice(0, 255);
  if (device) out.device = device.slice(0, 64);
  if (browser) out.browser = browser.slice(0, 64);
  if (os) out.os = os.slice(0, 64);
  if (country) out.country = country.slice(0, 16);
  if (event) out.event = event.slice(0, 64);
  if (utm) out.utm = utm.slice(0, 120);
  if (identified === "yes" || identified === "no") out.identified = identified;
  return out;
}

export type AnalyticsFilters = {
  path?: string;
  source?: string;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  event?: string;
  utm?: string;
  identified?: "yes" | "no";
};

export function filterQuery(filters: AnalyticsFilters): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ["path", "source", "device", "browser", "os", "country", "event", "utm", "identified"] as const) {
    const value = filters[key];
    if (value) out[key] = value;
  }
  return out;
}

export function hasFilters(filters: AnalyticsFilters): boolean {
  return Object.keys(filterQuery(filters)).length > 0;
}

export function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

export function zonedParts(ts: number, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number } {
  const parts = zonedFormatter(timeZone).formatToParts(new Date(ts));
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  const year = values.year;
  const month = values.month;
  const day = values.day;
  const hour = values.hour === 24 ? 0 : values.hour;
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return { year, month, day, hour, minute: values.minute, second: values.second, weekday };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function dayKeyAt(ts: number, timeZone: string): string {
  const parts = zonedParts(ts, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function addDaysKey(key: string, delta: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function offsetAt(ts: number, timeZone: string): number {
  const parts = zonedParts(ts, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

export function dayStartAt(key: string, timeZone: string): number {
  const [year, month, day] = key.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day);
  let value = guess - offsetAt(guess, timeZone);
  const refined = guess - offsetAt(value, timeZone);
  if (refined !== value) value = refined;
  return value;
}

export type RangeSpec = {
  days: RangeDays;
  from: number;
  to: number;
  prevFrom: number;
  prevTo: number;
  tz: string;
  label: string;
};

export function getRange(days: RangeDays = 30, now = Date.now(), tz = siteTimeZone()): RangeSpec {
  const today = dayKeyAt(now, tz);
  if (days === 1) {
    const from = dayStartAt(today, tz);
    const prevFrom = dayStartAt(addDaysKey(today, -1), tz);
    return { days, from, to: now, prevFrom, prevTo: prevFrom + (now - from), tz, label: "Today" };
  }
  const from = dayStartAt(addDaysKey(today, -(days - 1)), tz);
  const prevFrom = dayStartAt(addDaysKey(today, -(2 * days - 1)), tz);
  return { days, from, to: now, prevFrom, prevTo: from - 1, tz, label: `Last ${days} days` };
}

type TimeWindow = { from: number; to: number };
type Bind = string | number;
type Where = { sql: string; params: Bind[] };

const EVENT_JOINS = "FROM event e JOIN visitor v ON v.id = e.visitor_id JOIN visit s ON s.id = e.visit_id";
const VISIT_JOINS = "FROM visit s JOIN visitor v ON v.id = s.visitor_id";

function eventWhere(window: TimeWindow, filters: AnalyticsFilters): Where {
  const clauses: string[] = ["e.ts >= ?", "e.ts <= ?"];
  const params: Bind[] = [window.from, window.to];
  if (filters.path) {
    clauses.push("e.path = ?");
    params.push(filters.path);
  }
  if (filters.event) {
    clauses.push("e.kind = 'event'", "e.name = ?");
    params.push(filters.event);
  }
  if (filters.source) {
    clauses.push("(CASE WHEN s.referrer_domain = '' THEN 'Direct' ELSE s.referrer_domain END) = ?");
    params.push(filters.source);
  }
  if (filters.device) {
    clauses.push("v.device = ?");
    params.push(filters.device);
  }
  if (filters.browser) {
    clauses.push("v.browser = ?");
    params.push(filters.browser);
  }
  if (filters.os) {
    clauses.push("v.os = ?");
    params.push(filters.os);
  }
  if (filters.country) {
    clauses.push("v.country = ?");
    params.push(filters.country);
  }
  if (filters.utm) {
    clauses.push("s.utm_source = ?");
    params.push(filters.utm);
  }
  if (filters.identified === "yes") {
    clauses.push("EXISTS (SELECT 1 FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email')");
  } else if (filters.identified === "no") {
    clauses.push("NOT EXISTS (SELECT 1 FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email')");
  }
  return { sql: clauses.join(" AND "), params };
}

function visitWhere(window: TimeWindow, filters: AnalyticsFilters): Where {
  const clauses: string[] = ["s.started_at >= ?", "s.started_at <= ?"];
  const params: Bind[] = [window.from, window.to];
  if (filters.source) {
    clauses.push("(CASE WHEN s.referrer_domain = '' THEN 'Direct' ELSE s.referrer_domain END) = ?");
    params.push(filters.source);
  }
  if (filters.device) {
    clauses.push("v.device = ?");
    params.push(filters.device);
  }
  if (filters.browser) {
    clauses.push("v.browser = ?");
    params.push(filters.browser);
  }
  if (filters.os) {
    clauses.push("v.os = ?");
    params.push(filters.os);
  }
  if (filters.country) {
    clauses.push("v.country = ?");
    params.push(filters.country);
  }
  if (filters.utm) {
    clauses.push("s.utm_source = ?");
    params.push(filters.utm);
  }
  if (filters.path) {
    clauses.push("EXISTS (SELECT 1 FROM event fe WHERE fe.visit_id = s.id AND fe.path = ?)");
    params.push(filters.path);
  }
  if (filters.event) {
    clauses.push("EXISTS (SELECT 1 FROM event fe WHERE fe.visit_id = s.id AND fe.kind = 'event' AND fe.name = ?)");
    params.push(filters.event);
  }
  if (filters.identified === "yes") {
    clauses.push("EXISTS (SELECT 1 FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email')");
  } else if (filters.identified === "no") {
    clauses.push("NOT EXISTS (SELECT 1 FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email')");
  }
  return { sql: clauses.join(" AND "), params };
}

export type PeriodTotals = {
  people: number;
  visits: number;
  pageviews: number;
  events: number;
  bounceRate: number;
  avgVisitSeconds: number;
  pagesPerVisit: number;
  eventsPerVisit: number;
  newPeople: number;
  returningPeople: number;
};

function periodTotals(db: Db, window: TimeWindow, filters: AnalyticsFilters): PeriodTotals {
  const ew = eventWhere(window, filters);
  const eventRow = db
    .prepare(
      `SELECT COUNT(DISTINCT v.person_id) AS people,
              COALESCE(SUM(CASE WHEN e.kind = 'pageview' THEN 1 ELSE 0 END), 0) AS pageviews,
              COALESCE(SUM(CASE WHEN e.kind = 'event' THEN 1 ELSE 0 END), 0) AS events
       ${EVENT_JOINS} WHERE ${ew.sql}`
    )
    .get(...ew.params) as { people: number; pageviews: number; events: number };
  const newRow = db
    .prepare(
      `SELECT COUNT(DISTINCT v.person_id) AS count
       ${EVENT_JOINS} JOIN person p ON p.id = v.person_id
       WHERE ${ew.sql} AND p.created_at >= ?`
    )
    .get(...ew.params, window.from) as { count: number };
  const vw = visitWhere(window, filters);
  const visitRow = db
    .prepare(
      `SELECT COUNT(*) AS visits,
              COALESCE(SUM(CASE WHEN s.pageviews <= 1 AND s.events = 0 THEN 1 ELSE 0 END), 0) AS bounced,
              COALESCE(AVG(s.last_at - s.started_at), 0) AS avgMs
       ${VISIT_JOINS} WHERE ${vw.sql}`
    )
    .get(...vw.params) as { visits: number; bounced: number; avgMs: number };

  const people = Number(eventRow.people ?? 0);
  const pageviews = Number(eventRow.pageviews ?? 0);
  const events = Number(eventRow.events ?? 0);
  const visits = Number(visitRow.visits ?? 0);
  const newPeople = Math.min(people, Number(newRow.count ?? 0));
  return {
    people,
    visits,
    pageviews,
    events,
    bounceRate: visits > 0 ? Math.round((Number(visitRow.bounced) / visits) * 100) : 0,
    avgVisitSeconds: Math.round(Number(visitRow.avgMs) / 1000),
    pagesPerVisit: visits > 0 ? Math.round((pageviews / visits) * 10) / 10 : 0,
    eventsPerVisit: visits > 0 ? Math.round((events / visits) * 10) / 10 : 0,
    newPeople,
    returningPeople: Math.max(0, people - newPeople),
  };
}

export type SeriesPoint = {
  key: string;
  label: string;
  pageviews: number;
  people: number;
  visits: number;
  events: number;
};

type EventPointRow = { ts: number; kind: string; personId: string; visitId: string };

function eventPointRows(db: Db, window: TimeWindow, filters: AnalyticsFilters): EventPointRow[] {
  const ew = eventWhere(window, filters);
  return db
    .prepare(`SELECT e.ts AS ts, e.kind AS kind, v.person_id AS personId, e.visit_id AS visitId ${EVENT_JOINS} WHERE ${ew.sql}`)
    .all(...ew.params) as unknown as EventPointRow[];
}

function dayLabel(key: string): string {
  const [, month, day] = key.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[month - 1]} ${day}`;
}

function buildSeries(rows: EventPointRow[], window: TimeWindow, days: RangeDays, tz: string): SeriesPoint[] {
  if (days === 1) {
    const buckets = Array.from({ length: 24 }, (_, index) => ({
      key: String(index),
      label: `${pad(index)}:00`,
      pageviews: 0,
      people: new Set<string>(),
      visits: new Set<string>(),
      events: 0,
    }));
    for (const row of rows) {
      const hour = zonedParts(row.ts, tz).hour;
      const bucket = buckets[hour];
      if (row.kind === "pageview") bucket.pageviews++;
      else bucket.events++;
      bucket.people.add(row.personId);
      bucket.visits.add(row.visitId);
    }
    return buckets.map((bucket) => ({
      key: bucket.key,
      label: bucket.label,
      pageviews: bucket.pageviews,
      people: bucket.people.size,
      visits: bucket.visits.size,
      events: bucket.events,
    }));
  }
  const startKey = dayKeyAt(window.from, tz);
  const indexByKey = new Map<string, number>();
  const buckets = Array.from({ length: days }, (_, index) => {
    const key = addDaysKey(startKey, index);
    indexByKey.set(key, index);
    return { key, label: dayLabel(key), pageviews: 0, people: new Set<string>(), visits: new Set<string>(), events: 0 };
  });
  for (const row of rows) {
    const index = indexByKey.get(dayKeyAt(row.ts, tz));
    if (index === undefined) continue;
    const bucket = buckets[index];
    if (row.kind === "pageview") bucket.pageviews++;
    else bucket.events++;
    bucket.people.add(row.personId);
    bucket.visits.add(row.visitId);
  }
  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    pageviews: bucket.pageviews,
    people: bucket.people.size,
    visits: bucket.visits.size,
    events: bucket.events,
  }));
}

function buildHeatmap(rows: EventPointRow[], tz: string): { matrix: number[][]; max: number } {
  const matrix = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  let max = 0;
  for (const row of rows) {
    const parts = zonedParts(row.ts, tz);
    matrix[parts.weekday][parts.hour]++;
    if (matrix[parts.weekday][parts.hour] > max) max = matrix[parts.weekday][parts.hour];
  }
  return { matrix, max };
}

export type BreakdownRow = { key: string; count: number; people: number; share: number };

export type Breakdowns = {
  sources: BreakdownRow[];
  devices: BreakdownRow[];
  countries: BreakdownRow[];
  browsers: BreakdownRow[];
  os: BreakdownRow[];
  entryPages: BreakdownRow[];
  exitPages: BreakdownRow[];
  campaigns: BreakdownRow[];
  pages: BreakdownRow[];
  events: BreakdownRow[];
};

function withShare(rows: { key: string; count: number; people: number }[], total: number): BreakdownRow[] {
  return rows.map((row) => ({
    key: row.key,
    count: Number(row.count),
    people: Number(row.people),
    share: total > 0 ? Math.round((Number(row.count) / total) * 1000) / 10 : 0,
  }));
}

function visitBreakdown(
  db: Db,
  window: TimeWindow,
  filters: AnalyticsFilters,
  keyExpr: string,
  total: number,
  // derive: visit breakdown cap; top ten covers the head of every dimension shown in reports
  limit = 10,
  extra: string[] = [],
  extraParams: Bind[] = []
): BreakdownRow[] {
  const vw = visitWhere(window, filters);
  const clauses = [vw.sql, ...extra];
  const rows = db
    .prepare(
      `SELECT ${keyExpr} AS key, COUNT(*) AS count, COUNT(DISTINCT v.person_id) AS people
       ${VISIT_JOINS} WHERE ${clauses.join(" AND ")} GROUP BY key ORDER BY count DESC, key ASC LIMIT ?`
    )
    .all(...vw.params, ...extraParams, limit) as unknown as { key: string; count: number; people: number }[];
  return withShare(rows.filter((row) => row.key !== ""), total);
}

function eventBreakdown(
  db: Db,
  window: TimeWindow,
  filters: AnalyticsFilters,
  keyExpr: string,
  total: number,
  // derive: event breakdown cap; top ten covers the head of every dimension shown in reports
  limit = 10,
  extra: string[] = [],
  extraParams: Bind[] = []
): BreakdownRow[] {
  const ew = eventWhere(window, filters);
  const clauses = [ew.sql, ...extra];
  const rows = db
    .prepare(
      `SELECT ${keyExpr} AS key, COUNT(*) AS count, COUNT(DISTINCT v.person_id) AS people
       ${EVENT_JOINS} WHERE ${clauses.join(" AND ")} GROUP BY key ORDER BY count DESC, key ASC LIMIT ?`
    )
    .all(...ew.params, ...extraParams, limit) as unknown as { key: string; count: number; people: number }[];
  return withShare(rows.filter((row) => row.key !== ""), total);
}

export function getBreakdowns(db: Db, range: RangeSpec, filters: AnalyticsFilters, totals?: PeriodTotals): Breakdowns {
  const current = totals ?? periodTotals(db, range, filters);
  const totalVisits = current.visits;
  const totalPageviews = current.pageviews;
  const totalEvents = current.events;
  return {
    sources: visitBreakdown(
      db,
      range,
      filters,
      "CASE WHEN s.referrer_domain = '' THEN 'Direct' ELSE s.referrer_domain END",
      totalVisits,
      12
    ),
    devices: visitBreakdown(db, range, filters, "CASE WHEN v.device = '' THEN 'Unknown' ELSE v.device END", totalVisits, 8),
    countries: visitBreakdown(db, range, filters, "CASE WHEN v.country = '' THEN 'Unknown' ELSE v.country END", totalVisits, 12),
    browsers: visitBreakdown(db, range, filters, "CASE WHEN v.browser = '' THEN 'Unknown' ELSE v.browser END", totalVisits, 10),
    os: visitBreakdown(db, range, filters, "CASE WHEN v.os = '' THEN 'Unknown' ELSE v.os END", totalVisits, 10),
    entryPages: visitBreakdown(db, range, filters, "CASE WHEN s.entry_path = '' THEN '/' ELSE s.entry_path END", totalVisits, 10),
    exitPages: visitBreakdown(db, range, filters, "CASE WHEN s.exit_path = '' THEN '/' ELSE s.exit_path END", totalVisits, 10),
    campaigns: visitBreakdown(db, range, filters, "s.utm_source", totalVisits, 12, ["s.utm_source <> ''"]),
    pages: eventBreakdown(db, range, filters, "e.path", totalPageviews, 12, ["e.kind = 'pageview'", "e.path <> ''"]),
    events: eventBreakdown(db, range, filters, "e.name", totalEvents, 12, ["e.kind = 'event'", "e.name <> ''"]),
  };
}

export type ActivityRow = {
  id: number;
  ts: number;
  kind: string;
  name: string;
  path: string;
  title: string;
  props: string;
  visitId: string;
  personId: string;
  email: string;
  device: string;
  browser: string;
  os: string;
  country: string;
  source: string;
};

// derive: default activity feed length; twenty rows fills a full-width recent-activity panel
export function getActivityRows(db: Db, window: TimeWindow, filters: AnalyticsFilters, limit = 20): ActivityRow[] {
  const ew = eventWhere(window, filters);
  return db
    .prepare(
      `SELECT e.id AS id, e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path, e.title AS title, e.props AS props,
              e.visit_id AS visitId, v.person_id AS personId, v.device AS device, v.browser AS browser, v.os AS os,
              v.country AS country,
              CASE WHEN s.referrer_domain = '' THEN 'Direct' ELSE s.referrer_domain END AS source,
              COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email
       ${EVENT_JOINS}
       WHERE ${ew.sql} ORDER BY e.ts DESC, e.id DESC LIMIT ?`
    )
    .all(...ew.params, limit) as unknown as ActivityRow[];
}

export type RecordingStatus = {
  lastEventAt: number | null;
  lastEvent: { ts: number; kind: string; name: string; path: string; personId: string; email: string } | null;
  eventsToday: number;
  peopleToday: number;
  pageviewsToday: number;
  events24h: number;
  active: boolean;
  tz: string;
  today: string;
};

export function getRecordingStatus(db: Db, now = Date.now(), tz = siteTimeZone()): RecordingStatus {
  const today = dayKeyAt(now, tz);
  const todayStart = dayStartAt(today, tz);
  const lastRow = db
    .prepare(
      `SELECT e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path, v.person_id AS personId,
              COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email
       FROM event e JOIN visitor v ON v.id = e.visitor_id ORDER BY e.ts DESC, e.id DESC LIMIT 1`
    )
    .get() as { ts: number; kind: string; name: string; path: string; personId: string; email: string } | undefined;
  const todayRow = db
    .prepare(
      `SELECT COUNT(*) AS events, COUNT(DISTINCT v.person_id) AS people,
              COALESCE(SUM(CASE WHEN e.kind = 'pageview' THEN 1 ELSE 0 END), 0) AS pageviews
       FROM event e JOIN visitor v ON v.id = e.visitor_id WHERE e.ts >= ? AND e.ts <= ?`
    )
    .get(todayStart, now) as { events: number; people: number; pageviews: number };
  const dayRow = db.prepare("SELECT COUNT(*) AS count FROM event WHERE ts >= ? AND ts <= ?").get(now - 24 * 60 * 60 * 1000, now) as {
    count: number;
  };
  const lastEventAt = lastRow ? Number(lastRow.ts) : null;
  return {
    lastEventAt,
    lastEvent: lastRow ? { ...lastRow, ts: Number(lastRow.ts) } : null,
    eventsToday: Number(todayRow.events),
    peopleToday: Number(todayRow.people),
    pageviewsToday: Number(todayRow.pageviews),
    events24h: Number(dayRow.count),
    active: lastEventAt !== null && now - lastEventAt < 24 * 60 * 60 * 1000,
    tz,
    today,
  };
}

export type OverviewAnalytics = {
  range: RangeSpec;
  filters: AnalyticsFilters;
  totals: { current: PeriodTotals; previous: PeriodTotals };
  series: SeriesPoint[];
  prevSeries: SeriesPoint[];
  heatmap: { matrix: number[][]; max: number };
  breakdowns: Breakdowns;
  recent: ActivityRow[];
  recording: RecordingStatus;
};

export function getOverviewAnalytics(db: Db, range: RangeSpec, filters: AnalyticsFilters, now = Date.now()): OverviewAnalytics {
  const current = periodTotals(db, range, filters);
  const previous = periodTotals(db, { from: range.prevFrom, to: range.prevTo }, filters);
  const rows = eventPointRows(db, range, filters);
  const prevRows = eventPointRows(db, { from: range.prevFrom, to: range.prevTo }, filters);
  return {
    range,
    filters,
    totals: { current, previous },
    series: buildSeries(rows, range, range.days, range.tz),
    prevSeries: buildSeries(prevRows, { from: range.prevFrom, to: range.prevTo }, range.days, range.tz),
    heatmap: buildHeatmap(rows, range.tz),
    breakdowns: getBreakdowns(db, range, filters, current),
    recent: getActivityRows(db, range, filters, 14),
    recording: getRecordingStatus(db, now, range.tz),
  };
}

export type LiveSnapshot = {
  now: number;
  active5m: number;
  active30m: number;
  recent: ActivityRow[];
  recording: RecordingStatus;
};

export function getLiveSnapshot(db: Db, now = Date.now(), tz = siteTimeZone(), filters: AnalyticsFilters = {}): LiveSnapshot {
  const active = (minutes: number) => {
    const ew = eventWhere({ from: now - minutes * 60 * 1000, to: now }, filters);
    const row = db
      .prepare(`SELECT COUNT(DISTINCT e.visitor_id) AS count ${EVENT_JOINS} WHERE ${ew.sql}`)
      .get(...ew.params) as { count: number };
    return Number(row.count);
  };
  return {
    now,
    active5m: active(5),
    active30m: active(30),
    recent: getActivityRows(db, { from: now - 30 * 60 * 1000, to: now }, filters, 50),
    recording: getRecordingStatus(db, now, tz),
  };
}

export type PageRow = {
  path: string;
  views: number;
  people: number;
  events: number;
  entries: number;
  exits: number;
  share: number;
};

export function getPagesReport(db: Db, range: RangeSpec, filters: AnalyticsFilters): PageRow[] {
  const ew = eventWhere(range, filters);
  const viewRows = db
    .prepare(
      `SELECT e.path AS path, COUNT(*) AS views, COUNT(DISTINCT v.person_id) AS people
       ${EVENT_JOINS} WHERE ${ew.sql} AND e.kind = 'pageview' AND e.path <> '' GROUP BY e.path`
    )
    .all(...ew.params) as unknown as { path: string; views: number; people: number }[];
  const actionRows = db
    .prepare(
      `SELECT e.path AS path, COUNT(*) AS actions ${EVENT_JOINS}
       WHERE ${ew.sql} AND e.kind = 'event' AND e.path <> '' GROUP BY e.path`
    )
    .all(...ew.params) as unknown as { path: string; actions: number }[];
  const vw = visitWhere(range, filters);
  const entryRows = db
    .prepare(
      `SELECT s.entry_path AS path, COUNT(*) AS count ${VISIT_JOINS} WHERE ${vw.sql} AND s.entry_path <> '' GROUP BY s.entry_path`
    )
    .all(...vw.params) as unknown as { path: string; count: number }[];
  const exitRows = db
    .prepare(
      `SELECT s.exit_path AS path, COUNT(*) AS count ${VISIT_JOINS} WHERE ${vw.sql} AND s.exit_path <> '' GROUP BY s.exit_path`
    )
    .all(...vw.params) as unknown as { path: string; count: number }[];
  const map = new Map<string, PageRow>();
  const ensure = (path: string): PageRow => {
    let row = map.get(path);
    if (!row) {
      row = { path, views: 0, people: 0, events: 0, entries: 0, exits: 0, share: 0 };
      map.set(path, row);
    }
    return row;
  };
  for (const row of viewRows) {
    const entry = ensure(row.path);
    entry.views = Number(row.views);
    entry.people = Number(row.people);
  }
  for (const row of actionRows) ensure(row.path).events = Number(row.actions);
  for (const row of entryRows) ensure(row.path).entries = Number(row.count);
  for (const row of exitRows) ensure(row.path).exits = Number(row.count);
  const rows = [...map.values()].sort((a, b) => b.views - a.views || a.path.localeCompare(b.path)).slice(0, 200);
  const total = rows.reduce((sum, row) => sum + row.views, 0);
  return rows.map((row) => ({ ...row, share: total > 0 ? Math.round((row.views / total) * 1000) / 10 : 0 }));
}

export type PageDetail = {
  path: string;
  metrics: { views: number; people: number; entries: number; exits: number; events: number; viewsPerPerson: number };
  series: SeriesPoint[];
  prevSeries: SeriesPoint[];
  breakdowns: Breakdowns;
  topActions: { name: string; count: number; people: number }[];
  recent: ActivityRow[];
  people: { personId: string; email: string; interactions: number; lastSeen: number }[];
};

export function getPageDetail(db: Db, path: string, range: RangeSpec, filters: AnalyticsFilters): PageDetail {
  const scoped: AnalyticsFilters = { ...filters, path };
  const current = periodTotals(db, range, scoped);
  const rows = eventPointRows(db, range, scoped);
  const prevRows = eventPointRows(db, { from: range.prevFrom, to: range.prevTo }, scoped);
  const ew = eventWhere(range, scoped);
  const topActions = db
    .prepare(
      `SELECT e.name AS name, COUNT(*) AS count, COUNT(DISTINCT v.person_id) AS people
       ${EVENT_JOINS} WHERE ${ew.sql} AND e.kind = 'event' AND e.name <> ''
       GROUP BY e.name ORDER BY count DESC LIMIT 12`
    )
    .all(...ew.params) as unknown as { name: string; count: number; people: number }[];
  const vw = visitWhere(range, scoped);
  const entryCount = (
    db.prepare(`SELECT COUNT(*) AS count ${VISIT_JOINS} WHERE ${vw.sql} AND s.entry_path = ?`).get(...vw.params, path) as {
      count: number;
    }
  ).count;
  const exitCount = (
    db.prepare(`SELECT COUNT(*) AS count ${VISIT_JOINS} WHERE ${vw.sql} AND s.exit_path = ?`).get(...vw.params, path) as {
      count: number;
    }
  ).count;
  const peopleRows = db
    .prepare(
      `SELECT v.person_id AS personId,
              COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email,
              COUNT(*) AS interactions, MAX(e.ts) AS lastSeen
       ${EVENT_JOINS} WHERE ${ew.sql} GROUP BY v.person_id ORDER BY lastSeen DESC LIMIT 12`
    )
    .all(...ew.params) as unknown as { personId: string; email: string; interactions: number; lastSeen: number }[];
  return {
    path,
    metrics: {
      views: current.pageviews,
      people: current.people,
      entries: Number(entryCount),
      exits: Number(exitCount),
      events: current.events,
      viewsPerPerson: current.people > 0 ? Math.round((current.pageviews / current.people) * 10) / 10 : 0,
    },
    series: buildSeries(rows, range, range.days, range.tz),
    prevSeries: buildSeries(prevRows, { from: range.prevFrom, to: range.prevTo }, range.days, range.tz),
    breakdowns: getBreakdowns(db, range, scoped, current),
    topActions: topActions.map((row) => ({ ...row, count: Number(row.count), people: Number(row.people) })),
    recent: getActivityRows(db, range, scoped, 20),
    people: peopleRows.map((row) => ({ ...row, interactions: Number(row.interactions), lastSeen: Number(row.lastSeen) })),
  };
}

export type VisitRow = {
  id: string;
  startedAt: number;
  lastAt: number;
  duration: number;
  entryPath: string;
  exitPath: string;
  referrerDomain: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  pageviews: number;
  events: number;
  visitorId: string;
  personId: string;
  email: string;
  stage: string;
  browser: string;
  os: string;
  device: string;
  screen: string;
  country: string;
  traits: string;
};

const VISIT_SELECT = `
  SELECT s.id AS id, s.started_at AS startedAt, s.last_at AS lastAt,
         (s.last_at - s.started_at) AS duration,
         s.entry_path AS entryPath, s.exit_path AS exitPath, s.referrer_domain AS referrerDomain,
         s.utm_source AS utmSource, s.utm_medium AS utmMedium, s.utm_campaign AS utmCampaign,
         s.pageviews AS pageviews, s.events AS events, s.traits AS traits,
         v.id AS visitorId, v.person_id AS personId, v.browser AS browser, v.os AS os, v.device AS device,
         v.screen AS screen, v.country AS country,
         p.stage AS stage,
         COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email
  FROM visit s
  JOIN visitor v ON v.id = s.visitor_id
  JOIN person p ON p.id = v.person_id
`;

export function getVisits(
  db: Db,
  range: RangeSpec,
  filters: AnalyticsFilters,
  // derive: visits report default page; 100 rows is the report page size; callers pass explicit pages/export caps
  limit = 100,
  offset = 0
): { total: number; rows: VisitRow[] } {
  const vw = visitWhere(range, filters);
  const total = Number(
    (db.prepare(`SELECT COUNT(*) AS count ${VISIT_JOINS} WHERE ${vw.sql}`).get(...vw.params) as { count: number }).count
  );
  const rows = db
    .prepare(`${VISIT_SELECT} WHERE ${vw.sql} ORDER BY s.last_at DESC, s.id DESC LIMIT ? OFFSET ?`)
    .all(...vw.params, limit, offset) as unknown as VisitRow[];
  return { total, rows: rows.map(normalizeVisit) };
}

function normalizeVisit(row: VisitRow): VisitRow {
  return {
    ...row,
    startedAt: Number(row.startedAt),
    lastAt: Number(row.lastAt),
    duration: Number(row.duration),
    pageviews: Number(row.pageviews),
    events: Number(row.events),
  };
}

export type VisitEvent = {
  id: number;
  ts: number;
  kind: string;
  name: string;
  path: string;
  title: string;
  referrer: string;
  props: string;
};

export type VisitDetail = {
  visit: VisitRow;
  events: VisitEvent[];
  person: { id: string; firstSeen: number; lastSeen: number; stage: string };
  traits: Record<string, unknown>;
};

export function getVisitDetail(db: Db, id: string): VisitDetail | null {
  const row = db.prepare(`${VISIT_SELECT} WHERE s.id = ?`).get(id) as VisitRow | undefined;
  if (!row) return null;
  const visit = normalizeVisit(row);
  const events = db
    .prepare(
      `SELECT id, ts, kind, name, path, title, referrer, props FROM event WHERE visit_id = ? ORDER BY ts ASC, id ASC LIMIT 500`
    )
    .all(id) as unknown as VisitEvent[];
  const personRow = db
    .prepare("SELECT id, created_at AS firstSeen, last_seen AS lastSeen, stage FROM person WHERE id = ?")
    .get(visit.personId) as { id: string; firstSeen: number; lastSeen: number; stage: string } | undefined;
  if (!personRow) return null;
  let traits: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(visit.traits);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) traits = parsed as Record<string, unknown>;
  } catch {
    traits = {};
  }
  return {
    visit,
    events: events.map((event) => ({ ...event, ts: Number(event.ts), id: Number(event.id) })),
    person: { ...personRow, firstSeen: Number(personRow.firstSeen), lastSeen: Number(personRow.lastSeen) },
    traits,
  };
}

export type FunnelStep = { kind: "page" | "event"; value: string };

export function encodeFunnelStep(step: FunnelStep): string {
  return `${step.kind}:${step.value}`;
}

export function parseFunnelSteps(raw: string | string[] | undefined): FunnelStep[] {
  if (raw === undefined) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const out: FunnelStep[] = [];
  for (const item of list) {
    for (const part of item.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const colon = trimmed.indexOf(":");
      if (colon < 0) {
        out.push({ kind: "event", value: trimmed.slice(0, 512) });
        continue;
      }
      const kind = trimmed.slice(0, colon).trim();
      const value = trimmed.slice(colon + 1).trim();
      if (!value) continue;
      out.push({ kind: kind === "page" ? "page" : "event", value: value.slice(0, 512) });
    }
  }
  return out.slice(0, 8);
}

export type FunnelResultStep = {
  kind: "page" | "event";
  value: string;
  count: number;
  fromPrev: number;
  fromStart: number;
  avgSecondsFromPrev: number | null;
};

export type FunnelResult = {
  steps: FunnelResultStep[];
  overall: number;
  people: { personId: string; email: string; completedAt: number; seconds: number }[];
};

function stepMatches(row: { kind: string; name: string; path: string }, step: FunnelStep): boolean {
  if (step.kind === "page") return row.kind === "pageview" && row.path === step.value;
  return row.kind === "event" && row.name === step.value;
}

export function runFunnel(db: Db, range: RangeSpec, filters: AnalyticsFilters, steps: FunnelStep[]): FunnelResult {
  const empty: FunnelResult = { steps: [], overall: 0, people: [] };
  if (steps.length === 0) return empty;
  const ew = eventWhere(range, filters);
  const rows = db
    .prepare(
      `SELECT v.person_id AS personId, e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path
       ${EVENT_JOINS} WHERE ${ew.sql} ORDER BY v.person_id ASC, e.ts ASC, e.id ASC`
    )
    .all(...ew.params) as unknown as { personId: string; ts: number; kind: string; name: string; path: string }[];
  const tracks = new Map<string, { index: number; times: number[] }>();
  for (const row of rows) {
    let track = tracks.get(row.personId);
    if (!track) {
      track = { index: 0, times: [] };
      tracks.set(row.personId, track);
    }
    if (track.index >= steps.length) continue;
    if (stepMatches(row, steps[track.index])) {
      track.times.push(Number(row.ts));
      track.index++;
    }
  }
  const counts = Array.from({ length: steps.length }, () => 0);
  const deltas: number[][] = Array.from({ length: steps.length }, () => []);
  const completed: { personId: string; completedAt: number; seconds: number }[] = [];
  for (const [personId, track] of tracks) {
    for (let index = 0; index < track.index; index++) counts[index]++;
    for (let index = 1; index < track.index; index++) {
      deltas[index].push(Math.max(0, (track.times[index] - track.times[index - 1]) / 1000));
    }
    if (track.index === steps.length) {
      completed.push({
        personId,
        completedAt: track.times[steps.length - 1],
        seconds: Math.round((track.times[steps.length - 1] - track.times[0]) / 1000),
      });
    }
  }
  const emails = new Map<string, string>();
  for (const personId of new Set(completed.map((item) => item.personId))) {
    const row = db
      .prepare("SELECT value FROM identity WHERE person_id = ? AND kind = 'email' LIMIT 1")
      .get(personId) as { value: string } | undefined;
    if (row?.value) emails.set(personId, row.value);
  }
  const resultSteps: FunnelResultStep[] = steps.map((step, index) => {
    const count = counts[index];
    const previous = index === 0 ? count : counts[index - 1];
    const first = counts[0];
    const deltaValues = deltas[index];
    return {
      ...step,
      count,
      fromPrev: index === 0 ? (count > 0 ? 100 : 0) : previous > 0 ? Math.round((count / previous) * 1000) / 10 : 0,
      fromStart: first > 0 ? Math.round((count / first) * 1000) / 10 : 0,
      avgSecondsFromPrev:
        index === 0 || deltaValues.length === 0
          ? null
          : Math.round(deltaValues.reduce((sum, value) => sum + value, 0) / deltaValues.length),
    };
  });
  return {
    steps: resultSteps,
    overall: steps.length > 1 && counts[0] > 0 ? Math.round((counts[counts.length - 1] / counts[0]) * 1000) / 10 : 0,
    people: completed
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, 100)
      .map((item) => ({ ...item, email: emails.get(item.personId) ?? "" })),
  };
}

export type EventPropertySummary = { key: string; total: number; values: { value: string; count: number }[]; distinct: number };

export type EventDetail = {
  name: string;
  totals: PeriodTotals;
  firstSeen: number | null;
  lastSeen: number | null;
  series: SeriesPoint[];
  prevSeries: SeriesPoint[];
  properties: EventPropertySummary[];
  pages: { path: string; count: number; people: number }[];
  people: { personId: string; email: string; count: number; lastSeen: number }[];
  recent: ActivityRow[];
};

export function getEventDetail(db: Db, name: string, range: RangeSpec, filters: AnalyticsFilters): EventDetail {
  const scoped: AnalyticsFilters = { ...filters, event: name };
  const current = periodTotals(db, range, scoped);
  const ew = eventWhere(range, scoped);
  const bounds = db
    .prepare(`SELECT MIN(e.ts) AS firstSeen, MAX(e.ts) AS lastSeen ${EVENT_JOINS} WHERE ${ew.sql}`)
    .get(...ew.params) as { firstSeen: number | null; lastSeen: number | null };
  const propertyRows = db
    .prepare(`SELECT e.props AS props ${EVENT_JOINS} WHERE ${ew.sql}`)
    .all(...ew.params) as unknown as { props: string }[];
  const propertyMap = new Map<string, Map<string, number>>();
  for (const row of propertyRows) {
    for (const [key, raw] of Object.entries(parseProps(row.props))) {
      if (raw === null || raw === undefined || raw === "") continue;
      const value = (typeof raw === "object" ? JSON.stringify(raw) : String(raw)).slice(0, 120);
      if (!value) continue;
      let values = propertyMap.get(key);
      if (!values) {
        values = new Map();
        propertyMap.set(key, values);
      }
      values.set(value, (values.get(value) ?? 0) + 1);
    }
  }
  const properties: EventPropertySummary[] = [...propertyMap.entries()]
    .map(([key, values]) => {
      const sorted = [...values.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      return {
        key,
        total: sorted.reduce((sum, [, count]) => sum + count, 0),
        distinct: sorted.length,
        values: sorted.slice(0, 8).map(([value, count]) => ({ value, count })),
      };
    })
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key))
    .slice(0, 12);
  const pages = db
    .prepare(
      `SELECT e.path AS path, COUNT(*) AS count, COUNT(DISTINCT v.person_id) AS people
       ${EVENT_JOINS} WHERE ${ew.sql} AND e.path <> '' GROUP BY e.path ORDER BY count DESC LIMIT 12`
    )
    .all(...ew.params) as unknown as { path: string; count: number; people: number }[];
  const peopleRows = db
    .prepare(
      `SELECT v.person_id AS personId,
              COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email,
              COUNT(*) AS count, MAX(e.ts) AS lastSeen
       ${EVENT_JOINS} WHERE ${ew.sql} GROUP BY v.person_id ORDER BY count DESC, lastSeen DESC LIMIT 20`
    )
    .all(...ew.params) as unknown as { personId: string; email: string; count: number; lastSeen: number }[];
  const rows = eventPointRows(db, range, scoped);
  const prevRows = eventPointRows(db, { from: range.prevFrom, to: range.prevTo }, scoped);
  return {
    name,
    totals: current,
    firstSeen: bounds.firstSeen === null ? null : Number(bounds.firstSeen),
    lastSeen: bounds.lastSeen === null ? null : Number(bounds.lastSeen),
    series: buildSeries(rows, range, range.days, range.tz),
    prevSeries: buildSeries(prevRows, { from: range.prevFrom, to: range.prevTo }, range.days, range.tz),
    properties,
    pages: pages.map((row) => ({ path: row.path, count: Number(row.count), people: Number(row.people) })),
    people: peopleRows.map((row) => ({ ...row, count: Number(row.count), lastSeen: Number(row.lastSeen) })),
    recent: getActivityRows(db, range, scoped, 30),
  };
}

export type FilterOptions = {
  devices: string[];
  browsers: string[];
  os: string[];
  countries: string[];
  sources: string[];
  pages: { path: string; views: number }[];
  events: { name: string; count: number }[];
};

function distinct(db: Db, sql: string): string[] {
  return (db.prepare(sql).all() as unknown as { key: string }[]).map((row) => row.key).filter(Boolean);
}

export function getFilterOptions(db: Db): FilterOptions {
  return {
    devices: distinct(db, "SELECT DISTINCT device AS key FROM visitor WHERE device <> '' ORDER BY key"),
    browsers: distinct(db, "SELECT DISTINCT browser AS key FROM visitor WHERE browser <> '' ORDER BY key"),
    os: distinct(db, "SELECT DISTINCT os AS key FROM visitor WHERE os <> '' ORDER BY key"),
    countries: distinct(db, "SELECT DISTINCT country AS key FROM visitor WHERE country <> '' ORDER BY key"),
    sources: distinct(
      db,
      "SELECT DISTINCT CASE WHEN referrer_domain = '' THEN 'Direct' ELSE referrer_domain END AS key FROM visit ORDER BY key"
    ),
    pages: db
      .prepare("SELECT path, COUNT(*) AS views FROM event WHERE kind = 'pageview' AND path <> '' GROUP BY path ORDER BY views DESC LIMIT 80")
      .all() as unknown as { path: string; views: number }[],
    events: db
      .prepare("SELECT name, COUNT(*) AS count FROM event WHERE kind = 'event' AND name <> '' GROUP BY name ORDER BY count DESC LIMIT 80")
      .all() as unknown as { name: string; count: number }[],
  };
}
