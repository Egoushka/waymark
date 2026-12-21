import { getDb } from "@/lib/db";
import {
  getActivityRows,
  getPagesReport,
  getRange,
  getVisits,
  parseDays,
  parseFilters,
  siteTimeZone,
} from "@/lib/analytics";
import { getPeople } from "@/lib/queries";
import { isOwnerRequest } from "@/lib/session";

export const runtime = "nodejs";

function cell(value: unknown): string {
  const text = value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(cell).join(","), ...rows.map((row) => row.map(cell).join(","))].join("\n") + "\n";
}

export async function GET(request: Request) {
  if (!(await isOwnerRequest())) return new Response("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const search: Record<string, string | undefined> = {};
  for (const [key, value] of url.searchParams) search[key] = value;
  const dataset = url.searchParams.get("dataset") ?? "events";
  const days = parseDays(url.searchParams.get("range") ?? undefined);
  const filters = parseFilters(search);
  const range = getRange(days, Date.now(), siteTimeZone());
  const db = getDb();

  let headers: string[] = [];
  let rows: unknown[][] = [];
  if (dataset === "events") {
    headers = ["time_utc", "kind", "name", "path", "title", "person_id", "email", "device", "browser", "os", "country", "source", "visit_id", "props"];
    rows = getActivityRows(db, range, filters, 5000).map((row) => [
      new Date(row.ts).toISOString(),
      row.kind,
      row.name,
      row.path,
      row.title,
      row.personId,
      row.email,
      row.device,
      row.browser,
      row.os,
      row.country,
      row.source,
      row.visitId,
      row.props,
    ]);
  } else if (dataset === "visits") {
    headers = [
      "started_at_utc",
      "last_at_utc",
      "duration_seconds",
      "entry_path",
      "exit_path",
      "pageviews",
      "actions",
      "source",
      "utm_source",
      "person_id",
      "email",
      "stage",
      "device",
      "browser",
      "os",
      "country",
      "visit_id",
    ];
    rows = getVisits(db, range, filters, 5000, 0).rows.map((row) => [
      new Date(row.startedAt).toISOString(),
      new Date(row.lastAt).toISOString(),
      Math.round(row.duration / 1000),
      row.entryPath,
      row.exitPath,
      row.pageviews,
      row.events,
      row.referrerDomain || "Direct",
      row.utmSource,
      row.personId,
      row.email,
      row.stage,
      row.device,
      row.browser,
      row.os,
      row.country,
      row.id,
    ]);
  } else if (dataset === "pages") {
    headers = ["path", "views", "people", "entries", "exits", "actions", "share_percent"];
    rows = getPagesReport(db, range, filters).map((row) => [row.path, row.views, row.people, row.entries, row.exits, row.events, row.share]);
  } else if (dataset === "people") {
    headers = ["person_id", "email", "stage", "devices", "visits", "pageviews", "actions", "country", "first_seen_utc", "last_seen_utc"];
    rows = getPeople(db, url.searchParams.get("q") ?? "").map((person) => [
      person.id,
      person.email,
      person.stage,
      person.devices,
      person.visits,
      person.pageviews,
      person.events,
      person.country,
      new Date(person.firstSeen).toISOString(),
      new Date(person.lastSeen).toISOString(),
    ]);
  } else {
    return new Response("Unknown dataset. Use events, visits, pages or people.", { status: 400 });
  }

  return new Response(toCsv(headers, rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="waymark-${dataset}-${days}d.csv"`,
      "cache-control": "no-store",
    },
  });
}
