import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/lib/db";
import {
  addDaysKey,
  dayKeyAt,
  dayStartAt,
  encodeFunnelStep,
  getBreakdowns,
  getEventDetail,
  getFilterOptions,
  getLiveSnapshot,
  getOverviewAnalytics,
  getPageDetail,
  getPagesReport,
  getRange,
  getRecordingStatus,
  getVisitDetail,
  getVisits,
  parseFilters,
  parseFunnelSteps,
  runFunnel,
  zonedParts,
} from "../src/lib/analytics";
import { recordTrack } from "../src/lib/tracking";

const MAC_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);
const MIN = 60_000;
const DAY = 24 * 60 * 60 * 1000;

function seed(db: ReturnType<typeof openDb>) {
  const a = "11111111-1111-1111-1111-111111111111";
  const b = "22222222-2222-2222-2222-222222222222";
  const c = "33333333-3333-3333-3333-333333333333";
  // Person A, laptop, UA: visit 1 today, visit 2 yesterday
  recordTrack(db, { t: "pageview", p: "/", title: "Home" }, { visitorId: a, userAgent: MAC_UA, country: "UA", now: NOW - 2 * DAY });
  recordTrack(
    db,
    { t: "event", n: "waitlist-view", p: "/", props: { product: "postbox" } },
    { visitorId: a, userAgent: MAC_UA, country: "UA", now: NOW - 2 * DAY + 2 * MIN }
  );
  recordTrack(db, { t: "identify", email: "Lead@Example.com" }, { visitorId: a, userAgent: MAC_UA, country: "UA", now: NOW - 2 * DAY + 3 * MIN });
  recordTrack(db, { t: "pageview", p: "/blog", title: "Blog" }, { visitorId: a, userAgent: MAC_UA, country: "UA", now: NOW - DAY });
  recordTrack(
    db,
    { t: "event", n: "waitlist-signup", p: "/blog", props: { product: "postbox", answer: "$9/mo" } },
    { visitorId: a, userAgent: MAC_UA, country: "UA", now: NOW - DAY + MIN }
  );
  // Person B, phone, DE: visit today with outbound event
  recordTrack(db, { t: "pageview", p: "/", title: "Home" }, { visitorId: b, userAgent: IPHONE_UA, country: "DE", now: NOW - 20 * MIN });
  recordTrack(
    db,
    { t: "event", n: "outbound", p: "/", props: { url: "https://github.com/example" } },
    { visitorId: b, userAgent: IPHONE_UA, country: "DE", now: NOW - 19 * MIN }
  );
  // Person C, old event in previous period
  recordTrack(db, { t: "pageview", p: "/old", title: "Old" }, { visitorId: c, userAgent: MAC_UA, country: "UA", now: NOW - 9 * DAY });
  return { a, b, c };
}

test("timezone helpers compute local days and UTC boundaries", () => {
  // 2026-12-21 22:30 UTC is 2026-12-22 00:30 in Kyiv (winter, UTC+2)
  const ts = Date.UTC(2026, 11, 21, 22, 30);
  assert.equal(dayKeyAt(ts, "Europe/Kyiv"), "2026-12-22");
  assert.equal(zonedParts(ts, "Europe/Kyiv").hour, 0);
  assert.equal(dayStartAt("2026-12-22", "Europe/Kyiv"), Date.UTC(2026, 11, 21, 22, 0));
  assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
  const range = getRange(1, ts, "Europe/Kyiv");
  assert.equal(range.from, Date.UTC(2026, 11, 21, 22, 0));
  assert.equal(range.to, ts);
  assert.equal(range.prevFrom, Date.UTC(2026, 11, 20, 22, 0));
  assert.equal(getRange(7, ts, "Europe/Kyiv").days, 7);
  assert.deepEqual(parseFilters({ device: "mobile", source: "Direct", identified: "yes", range: "7" }), {
    device: "mobile",
    source: "Direct",
    identified: "yes",
  });
  assert.deepEqual(parseFilters({ identified: "maybe" }), {});
});

test("overview reports period totals, deltas source data, filters and breakdowns", () => {
  const db = openDb(":memory:");
  seed(db);
  const range = getRange(7, NOW, "UTC");
  const overview = getOverviewAnalytics(db, range, {}, NOW);
  assert.equal(overview.totals.current.people, 2);
  assert.equal(overview.totals.current.pageviews, 3);
  assert.equal(overview.totals.current.events, 3);
  assert.equal(overview.totals.current.visits, 3);
  assert.equal(overview.totals.current.newPeople, 2);
  assert.equal(overview.totals.previous.people, 1);
  assert.equal(overview.totals.previous.pageviews, 1);
  assert.equal(overview.series.length, 7);
  assert.equal(overview.series.reduce((sum, point) => sum + point.pageviews, 0), 3);
  assert.equal(overview.series.reduce((sum, point) => sum + point.people, 0), 3);
  assert.equal(overview.prevSeries.reduce((sum, point) => sum + point.pageviews, 0), 1);
  assert.equal(overview.heatmap.matrix.flat().reduce((sum, value) => sum + value, 0), 6);
  assert.equal(overview.breakdowns.sources[0].key, "Direct");
  assert.equal(overview.breakdowns.sources[0].count, 3);
  assert.equal(overview.breakdowns.devices.find((row) => row.key === "mobile")?.count, 1);
  assert.equal(overview.breakdowns.devices.find((row) => row.key === "desktop")?.count, 2);
  assert.equal(overview.breakdowns.countries.find((row) => row.key === "DE")?.count, 1);
  assert.equal(overview.breakdowns.pages.find((row) => row.key === "/")?.count, 2);
  assert.equal(overview.breakdowns.events.find((row) => row.key === "waitlist-view")?.count, 1);
  assert.equal(overview.recent[0].kind, "event");

  const mobile = getOverviewAnalytics(db, range, { device: "mobile" }, NOW);
  assert.equal(mobile.totals.current.people, 1);
  assert.equal(mobile.totals.current.pageviews, 1);
  assert.equal(mobile.totals.current.events, 1);
  assert.equal(mobile.breakdowns.sources[0].count, 1);
  assert.equal(mobile.heatmap.matrix.flat().reduce((sum, value) => sum + value, 0), 2);

  const identified = getOverviewAnalytics(db, range, { identified: "yes" }, NOW);
  assert.equal(identified.totals.current.people, 1);
  assert.equal(identified.totals.current.events, 2);

  const bySource = getBreakdowns(db, range, { source: "Direct" });
  assert.equal(bySource.devices.reduce((sum, row) => sum + row.count, 0), 3);
  db.close();
});

test("page report and page detail include entries, exits, actions and people", () => {
  const db = openDb(":memory:");
  seed(db);
  const range = getRange(7, NOW, "UTC");
  const pages = getPagesReport(db, range, {});
  const home = pages.find((row) => row.path === "/");
  assert.ok(home);
  assert.equal(home.views, 2);
  assert.equal(home.people, 2);
  assert.equal(home.events, 2);
  assert.equal(home.entries, 2);
  assert.equal(home.exits, 2);
  const blog = pages.find((row) => row.path === "/blog");
  assert.equal(blog?.views, 1);
  assert.equal(blog?.events, 1);
  assert.equal(blog?.share, 33.3);

  const detail = getPageDetail(db, "/", range, {});
  assert.equal(detail.metrics.views, 2);
  assert.equal(detail.metrics.people, 2);
  assert.equal(detail.metrics.entries, 2);
  assert.equal(detail.metrics.exits, 2);
  assert.equal(detail.metrics.events, 2);
  assert.equal(detail.metrics.viewsPerPerson, 1);
  assert.equal(detail.topActions.find((row) => row.name === "waitlist-view")?.count, 1);
  assert.equal(detail.breakdowns.sources[0].count, 2);
  assert.equal(detail.people.length, 2);
  db.close();
});

test("visit list and detail expose ordered journey, duration and traits", () => {
  const db = openDb(":memory:");
  seed(db);
  recordTrack(db, { t: "pageview", p: "/projects/", traits: { tz: "Europe/Kyiv" } }, {
    visitorId: "44444444-4444-4444-4444-444444444444",
    userAgent: MAC_UA,
    country: "PL",
    now: NOW - 10 * MIN,
  });
  const range = getRange(7, NOW, "UTC");
  const visits = getVisits(db, range, {});
  assert.equal(visits.total, 4);
  assert.equal(visits.rows.length, 4);
  const latest = visits.rows[0];
  assert.equal(latest.entryPath, "/projects/");
  const detail = getVisitDetail(db, latest.id);
  assert.ok(detail);
  assert.equal(detail.events.length, 1);
  assert.equal(detail.traits.tz, "Europe/Kyiv");
  assert.equal(detail.visit.country, "PL");
  const filtered = getVisits(db, range, { device: "mobile" });
  assert.equal(filtered.total, 1);
  assert.equal(filtered.rows[0].country, "DE");
  const paged = getVisits(db, range, {}, 2, 1);
  assert.equal(paged.total, 4);
  assert.equal(paged.rows.length, 2);
  db.close();
});

test("funnels count ordered steps, conversion rates and completed people", () => {
  const db = openDb(":memory:");
  seed(db);
  const range = getRange(7, NOW, "UTC");
  const steps = parseFunnelSteps(["page:/", "event:waitlist-view", "event:waitlist-signup"]);
  assert.deepEqual(steps, [
    { kind: "page", value: "/" },
    { kind: "event", value: "waitlist-view" },
    { kind: "event", value: "waitlist-signup" },
  ]);
  assert.equal(encodeFunnelStep(steps[0]), "page:/");
  const result = runFunnel(db, range, {}, steps);
  assert.equal(result.steps[0].count, 2);
  assert.equal(result.steps[1].count, 1);
  assert.equal(result.steps[2].count, 1);
  assert.equal(result.steps[1].fromPrev, 50);
  assert.equal(result.steps[2].fromPrev, 100);
  assert.equal(result.steps[2].fromStart, 50);
  assert.equal(result.overall, 50);
  assert.equal(result.people.length, 1);
  assert.equal(result.people[0].email, "lead@example.com");
  assert.ok(result.steps[1].avgSecondsFromPrev !== null);
  // mobile visitor only did "/" and outbound, so no waitlist-view
  const mobile = runFunnel(db, range, { device: "mobile" }, steps);
  assert.equal(mobile.steps[0].count, 1);
  assert.equal(mobile.steps[1].count, 0);
  db.close();
});

test("event detail aggregates props, pages, people and trend", () => {
  const db = openDb(":memory:");
  seed(db);
  const range = getRange(7, NOW, "UTC");
  const detail = getEventDetail(db, "waitlist-view", range, {});
  assert.equal(detail.totals.events, 1);
  assert.equal(detail.totals.people, 1);
  assert.equal(detail.properties.find((item) => item.key === "product")?.values[0].value, "postbox");
  assert.equal(detail.pages[0].path, "/");
  assert.equal(detail.people[0].email, "lead@example.com");
  assert.equal(detail.series.reduce((sum, point) => sum + point.events, 0), 1);
  const signup = getEventDetail(db, "waitlist-signup", range, {});
  assert.equal(signup.properties.find((item) => item.key === "answer")?.values[0].value, "$9/mo");
  db.close();
});

test("recording status and live snapshot reflect latest ingest", () => {
  const db = openDb(":memory:");
  const empty = getRecordingStatus(db, NOW, "UTC");
  assert.equal(empty.lastEventAt, null);
  assert.equal(empty.active, false);
  seed(db);
  const status = getRecordingStatus(db, NOW, "UTC");
  assert.equal(status.active, true);
  assert.equal(status.eventsToday, 2);
  assert.equal(status.peopleToday, 1);
  assert.equal(status.lastEvent?.name, "outbound");
  assert.equal(status.events24h, 4);
  const live = getLiveSnapshot(db, NOW, "UTC");
  assert.equal(live.active30m, 1);
  assert.equal(live.recent.length, 2);
  assert.equal(live.recording.lastEventAt, NOW - 19 * MIN);
  db.close();
});

test("filter options list dimensions and top pages/events", () => {
  const db = openDb(":memory:");
  seed(db);
  const options = getFilterOptions(db);
  assert.deepEqual(options.devices, ["desktop", "mobile"]);
  assert.ok(options.countries.includes("UA"));
  assert.ok(options.sources.includes("Direct"));
  assert.equal(options.pages[0].path, "/");
  assert.equal(options.pages[0].views, 2);
  assert.ok(options.events.some((event) => event.name === "waitlist-view"));
  db.close();
});
