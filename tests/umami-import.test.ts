import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, type Db } from "../src/lib/db";
import { getPeople } from "../src/lib/queries";
import { importUmami, parseUmamiExport } from "../src/lib/umami-import";

const SITE = "example.com";
const WEB = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

type Row = Record<string, unknown>;
const line = (table: string, row: Row) => JSON.stringify({ table, row: { website_id: WEB, ...row } });

const session = (id: string, extra: Row = {}) =>
  line("session", { session_id: id, browser: "chrome", os: "Mac OS", device: "laptop", screen: "1440x900", language: "en-US", country: "ua", distinct_id: null, created_at: "2026-10-01T10:00:00+00:00", ...extra });

const event = (id: string, sessionId: string, at: string, extra: Row = {}) =>
  line("website_event", { event_id: id, session_id: sessionId, visit_id: `visit-${sessionId}`, created_at: at, url_path: "/", event_type: 1, event_name: null, page_title: "Home", ...extra });

const BASE = [
  session("s1", { distinct_id: "reader-1" }),
  session("s2", { distinct_id: "reader-1" }),
  // Out of time order on purpose: the importer sorts.
  event("e2", "s1", "2026-10-01T10:05:00+00:00", { event_type: 2, event_name: "subscribe sent", url_path: "/blog" }),
  event("e1", "s1", "2026-10-01T10:00:00+00:00", { referrer_domain: "news.test", referrer_path: "/item", referrer_query: "id=1", utm_source: "hn" }),
  event("e3", "s1", "2026-10-01T10:06:00+00:00", { event_type: 5, url_path: "/blog" }),
  event("e4", "s2", "2026-10-02T09:00:00+00:00", { referrer_domain: "www.example.com" }),
  line("event_data", { website_event_id: "e2", data_key: "from", string_value: "post", data_type: 1 }),
  line("event_data", { website_event_id: "e2", data_key: "count", number_value: "2.0000", data_type: 2 }),
  line("event_data", { website_event_id: "e2", data_key: "__proto__", string_value: "kept", data_type: 1 }),
  line("session_data", { session_id: "s1", data_key: "tz", string_value: "Europe/Kyiv", data_type: 1 }),
];

const exportOf = (lines: string[]) => parseUmamiExport(lines.join("\n") + "\n");
const rows = (db: Db, sql: string) => db.prepare(sql).all().map((row) => ({ ...row })) as Row[];
const total = (db: Db, table: string) => Number(rows(db, `SELECT COUNT(*) AS n FROM ${table}`)[0].n);
const run = (db: Db, lines: string[], extra: { apply?: boolean; until?: number; websiteId?: string } = { apply: true }) =>
  importUmami(db, exportOf(lines), { siteHost: SITE, ...extra });
const NOTHING = { person: 0, visitor: 0, identity: 0, visit: 0, event: 0 };

test("dry run reports the import and writes nothing", () => {
  const db = openDb(":memory:");
  const report = run(db, BASE, {});
  assert.equal(report.applied, false);
  assert.deepEqual(report.added, { person: 1, visitor: 2, identity: 1, visit: 2, event: 3 });
  assert.deepEqual(report.skippedEventTypes, { "5": 1 });
  for (const table of ["person", "visitor", "identity", "visit", "event"]) assert.equal(total(db, table), 0);
});

test("maps sessions, visits, events and data to the Waymark schema", () => {
  const db = openDb(":memory:");
  const report = run(db, BASE);
  assert.equal(report.pageviews, 2);
  assert.equal(report.customEvents, 1);
  assert.equal(report.firstEventAt, "2026-10-01T10:00:00.000Z");

  assert.equal(getPeople(db, "reader-1").length, 1);
  const [visitor] = rows(db, "SELECT country, timezone, os FROM visitor WHERE timezone <> ''");
  assert.deepEqual(visitor, { country: "UA", timezone: "Europe/Kyiv", os: "Mac OS" });

  const [visit] = rows(db, "SELECT entry_path, exit_path, referrer_domain, utm_source, pageviews, events, traits FROM visit ORDER BY started_at LIMIT 1");
  assert.deepEqual(visit, { entry_path: "/", exit_path: "/blog", referrer_domain: "news.test", utm_source: "hn", pageviews: 1, events: 1, traits: '{"tz":"Europe/Kyiv"}' });

  const events = rows(db, "SELECT name, referrer, props FROM event ORDER BY ts");
  assert.equal(events[0].referrer, "https://news.test/item?id=1");
  assert.equal(events[1].name, "subscribe sent");
  assert.equal(events[1].props, '{"from":"post","count":2,"__proto__":"kept"}');
  assert.equal(events[2].referrer, "", "own subdomain referrers are internal");
});

test("re-running adds nothing and a later export adds only what is new", () => {
  const db = openDb(":memory:");
  const twin = event("e1b", "s1", "2026-10-01T10:00:00+00:00");
  assert.equal(run(db, [...BASE, twin]).added.event, 4, "identical twins are both kept");

  const again = run(db, [...BASE, twin]);
  assert.deepEqual(again.added, NOTHING);
  assert.equal(again.alreadyPresent, 4);

  const later = run(db, [...BASE, twin, event("e5", "s1", "2026-10-01T10:10:00+00:00", { url_path: "/about" })]);
  assert.equal(later.added.event, 1);
  assert.deepEqual(rows(db, "SELECT exit_path, pageviews, events FROM visit ORDER BY started_at LIMIT 1"), [{ exit_path: "/about", pageviews: 3, events: 1 }]);
});

test("a re-run respects people that were merged since the first import", () => {
  const db = openDb(":memory:");
  run(db, BASE);
  db.exec("INSERT INTO person (id, created_at, last_seen, stage) VALUES ('merged', 1, 1, 'customer')");
  db.exec("UPDATE visitor SET person_id = 'merged'; UPDATE identity SET person_id = 'merged'; DELETE FROM person WHERE id <> 'merged'");

  assert.deepEqual(run(db, BASE).added, NOTHING);
  assert.equal(total(db, "person"), 1);
});

test("until, website selection and missing sessions", () => {
  const cut = run(openDb(":memory:"), BASE, { apply: true, until: Date.parse("2026-10-02T00:00:00Z") });
  assert.equal(cut.afterCutoff, 1);
  assert.equal(cut.added.event, 2);

  const two = [...BASE, event("x1", "other", "2026-10-03T00:00:00+00:00", { website_id: OTHER })];
  assert.throws(() => run(openDb(":memory:"), two), /2 websites/);
  assert.equal(run(openDb(":memory:"), two, { apply: true, websiteId: WEB }).added.event, 3);

  const orphan = run(openDb(":memory:"), [event("o1", "gone", "2026-10-03 00:00:00", { visit_id: null })]);
  assert.equal(orphan.missingSessions, 1);
  assert.equal(orphan.firstEventAt, "2026-10-03T00:00:00.000Z", "zone-less timestamps are UTC");
});

test("a bad export fails without echoing row data and leaves the database untouched", () => {
  assert.throws(() => parseUmamiExport('{"table":"session","row":{"distinct_id":"secret@x.test"'), (error: Error) => {
    assert.match(error.message, /^Line 1 /);
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
  assert.throws(() => parseUmamiExport('{"table":"users","row":{}}'), /supported Umami table/);
  assert.throws(() => parseUmamiExport("\n"), /no sessions or events/);

  const db = openDb(":memory:");
  assert.throws(() => run(db, [...BASE, event("bad", "s1", "not a date")]), /created_at/);
  assert.equal(total(db, "visitor"), 0);
});

test("CLI is a dry run by default and backs up before --apply", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "waymark-umami-"));
  try {
    const file = path.join(dir, "waymark.db");
    const source = path.join(dir, "umami.ndjson");
    openDb(file).close();
    writeFileSync(source, BASE.join("\n"));
    const script = fileURLToPath(new URL("../scripts/import-umami.mjs", import.meta.url));
    const cli = (...args: string[]) =>
      spawnSync(process.execPath, [script, source, "--db", file, ...args], { encoding: "utf8", env: { ...process.env, SITE_ORIGIN: `https://${SITE}` } });
    const backups = () => readdirSync(dir).filter((name) => name.includes(".pre-umami-")).length;

    const dry = cli();
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(JSON.parse(dry.stdout).added.event, 3);
    assert.equal(backups(), 0);

    const applied = cli("--apply");
    assert.equal(applied.status, 0, applied.stderr);
    assert.equal(JSON.parse(applied.stdout).applied, true);
    assert.equal(backups(), 1);

    const repeat = cli("--apply");
    assert.match(repeat.stderr, /Nothing new/);
    assert.equal(backups(), 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
