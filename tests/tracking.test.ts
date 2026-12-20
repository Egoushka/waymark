import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/lib/db";
import { parseTrackInput, recordTrack } from "../src/lib/tracking";
import { getEventSummary, getOverview, getPeople, getPerson } from "../src/lib/queries";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

test("parses and rejects input", () => {
  assert.equal(parseTrackInput({ t: "pageview", p: "/blog" }).ok, true);
  assert.equal(parseTrackInput({ t: "event", n: "subscribe-sent", p: "/", props: { from: "post", count: 2, bad: { x: 1 } } }).ok, true);
  assert.equal(parseTrackInput({ t: "event", n: "bad name!" }).ok, false);
  assert.equal(parseTrackInput({ t: "pageview", p: "//evil.test" }).ok, false);
  assert.equal(parseTrackInput({ t: "identify", email: "not-an-email" }).ok, false);
});

test("visitor stays the same across pageviews and gets one visit", () => {
  const db = openDb(":memory:");
  const first = recordTrack(db, { t: "pageview", p: "/", title: "Home" }, { userAgent: UA, now: 1_000_000 });
  assert.equal(first.stored, true);
  assert.equal(first.setVisitorCookie, true);
  const second = recordTrack(db, { t: "event", n: "subscribe-sent", p: "/", props: { from: "footer" } }, { visitorId: first.visitorId, userAgent: UA, now: 1_060_000 });
  assert.equal(second.visitorId, first.visitorId);
  assert.equal(second.setVisitorCookie, false);
  const people = getPeople(db);
  assert.equal(people.length, 1);
  assert.equal(people[0].visits, 1);
  assert.equal(people[0].pageviews, 1);
  assert.equal(people[0].events, 1);
  const events = getEventSummary(db, 30, 1_060_000);
  assert.equal(events.summary[0].name, "subscribe-sent");
  assert.equal(events.summary[0].count, 1);
  db.close();
});

test("email identify merges two browsers into one person", () => {
  const db = openDb(":memory:");
  const laptop = recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now: 1_000_000 });
  const phone = recordTrack(db, { t: "pageview", p: "/" }, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1", now: 1_100_000 });
  assert.equal(getPeople(db).length, 2);
  recordTrack(db, { t: "identify", email: "Reader@Example.com" }, { visitorId: laptop.visitorId, userAgent: UA, now: 1_200_000 });
  recordTrack(db, { t: "identify", email: "reader@example.com" }, { visitorId: phone.visitorId, userAgent: UA, now: 1_300_000 });
  const people = getPeople(db);
  assert.equal(people.length, 1);
  assert.equal(people[0].email, "reader@example.com");
  assert.equal(people[0].devices, 2);
  const detail = getPerson(db, people[0].id);
  assert.equal(detail?.visits.length, 2);
  db.close();
});

test("bots are dropped and do not create a visitor", () => {
  const db = openDb(":memory:");
  const result = recordTrack(db, { t: "pageview", p: "/" }, { userAgent: "curl/8.0", now: 1_000_000 });
  assert.equal(result.stored, false);
  assert.equal(result.bot, true);
  assert.equal(getPeople(db).length, 0);
  db.close();
});

test("overview counts people once and computes bounce rate", () => {
  const db = openDb(":memory:");
  const a = recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now: 1_000_000 });
  recordTrack(db, { t: "pageview", p: "/blog" }, { visitorId: a.visitorId, userAgent: UA, now: 1_030_000 });
  recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now: 1_030_000 });
  const overview = getOverview(db, 30, 1_030_000);
  assert.equal(overview.totals.people, 2);
  assert.equal(overview.totals.pageviews, 3);
  assert.equal(overview.totals.bounceRate, 50);
  db.close();
});
