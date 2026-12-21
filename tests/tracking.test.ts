import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/lib/db";
import { anonymousVisitorId, parseTrackInput, recordTrack, resolveVisitorId } from "../src/lib/tracking";
import { getEventSummary, getOverview, getPeople, getPerson } from "../src/lib/queries";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

test("parses and rejects input", () => {
  assert.equal(parseTrackInput({ t: "pageview", p: "/blog" }).ok, true);
  assert.equal(parseTrackInput({ t: "event", n: "subscribe-sent", p: "/", props: { from: "post", count: 2, bad: { x: 1 } } }).ok, true);
  assert.equal(parseTrackInput({ t: "event", n: "bad name!" }).ok, false);
  assert.equal(parseTrackInput({ t: "pageview", p: "//evil.test" }).ok, false);
  assert.equal(parseTrackInput({ t: "identify", email: "not-an-email" }).ok, false);
  assert.equal(parseTrackInput({ t: "identify", remember: true }).ok, true);
  assert.equal(parseTrackInput({ t: "identify" }).ok, false);
});

test("cookieless visitor id is a monthly HMAC and opt-in cookie wins", () => {
  const uuid = "12345678-1234-1234-1234-123456789abc";
  const dec = Date.UTC(2026, 11, 5);
  const jan = Date.UTC(2027, 0, 5);
  const a = resolveVisitorId({ ip: "203.0.113.7", userAgent: UA, now: dec, secret: "secret" });
  const b = resolveVisitorId({ ip: "203.0.113.7", userAgent: UA, now: dec + 86400000, secret: "secret" });
  const c = resolveVisitorId({ ip: "203.0.113.7", userAgent: UA, now: jan, secret: "secret" });
  const otherIp = resolveVisitorId({ ip: "203.0.113.8", userAgent: UA, now: dec, secret: "secret" });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, otherIp);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(a, anonymousVisitorId({ ip: "203.0.113.7", userAgent: UA, now: dec, secret: "secret" }));
  const opt = resolveVisitorId({ optInVisitorId: uuid, ip: "203.0.113.7", userAgent: UA, now: dec, secret: "secret" });
  const optLater = resolveVisitorId({ optInVisitorId: uuid, ip: "198.51.100.4", userAgent: "other", now: jan, secret: "secret" });
  assert.equal(opt, optLater);
  assert.notEqual(opt, a);
  assert.notEqual(resolveVisitorId({ optInVisitorId: "not-a-uuid", ip: "203.0.113.7", userAgent: UA, now: dec, secret: "secret" }), opt);
});

test("visitor stays the same across pageviews and gets one visit", () => {
  const db = openDb(":memory:");
  const first = recordTrack(
    db,
    { t: "pageview", p: "/", title: "Home", r: "https://news.ycombinator.com/item?id=1", utm: { source: "hn", medium: "social", campaign: "launch" } },
    { userAgent: UA, now: 1_000_000 }
  );
  assert.equal(first.stored, true);
  const visit = db.prepare("SELECT referrer_domain, utm_source, utm_medium, utm_campaign FROM visit LIMIT 1").get() as {
    referrer_domain: string;
    utm_source: string;
    utm_medium: string;
    utm_campaign: string;
  };
  assert.equal(visit.referrer_domain, "news.ycombinator.com");
  assert.equal(visit.utm_source, "hn");
  assert.equal(visit.utm_medium, "social");
  assert.equal(visit.utm_campaign, "launch");
  const second = recordTrack(db, { t: "event", n: "subscribe-sent", p: "/", props: { from: "footer" } }, { visitorId: first.visitorId, userAgent: UA, now: 1_060_000 });
  assert.equal(second.visitorId, first.visitorId);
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

test("self-referrals stay empty after the configured site origin", () => {
  const db = openDb(":memory:");
  process.env.SITE_ORIGIN = "https://hrabovskyi.online";
  const tracked = recordTrack(
    db,
    { t: "pageview", p: "/", r: "https://hrabovskyi.online/blog/" },
    { userAgent: UA, now: 1_000_000 }
  );
  assert.equal(tracked.stored, true);
  assert.equal((db.prepare("SELECT referrer_domain FROM visit LIMIT 1").get() as { referrer_domain: string }).referrer_domain, "");
  delete process.env.SITE_ORIGIN;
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

test("remember joins the cookieless visitor to the opt-in cookie without losing notes or stage", () => {
  const db = openDb(":memory:");
  const anonId = "11111111-1111-1111-1111-111111111111";
  const optInId = "22222222-2222-2222-2222-222222222222";
  recordTrack(db, { t: "pageview", p: "/postbox/" }, { visitorId: anonId, userAgent: UA, now: 1_000_000 });
  const person = getPeople(db)[0];
  db.prepare("UPDATE person SET stage = ? WHERE id = ?").run("waitlist", person.id);
  db.prepare("INSERT INTO person_note (person_id, body, created_at) VALUES (?, ?, ?)").run(person.id, "Met at a meetup", 1_001_000);
  recordTrack(db, { t: "identify", remember: true }, { visitorId: optInId, anonymousVisitorId: anonId, userAgent: UA, now: 1_060_000 });
  const people = getPeople(db);
  assert.equal(people.length, 1);
  assert.equal(people[0].stage, "waitlist");
  assert.equal(people[0].devices, 2);
  const detail = getPerson(db, people[0].id);
  assert.equal(detail?.notes[0]?.body, "Met at a meetup");
  db.close();
});

test("traits are stored on the visit, not as an event", () => {
  const db = openDb(":memory:");
  const id = "33333333-3333-3333-3333-333333333333";
  recordTrack(
    db,
    { t: "pageview", p: "/", traits: { tz: "Europe/Kyiv", scheme: "dark", vw: 1300, net: "4g" } },
    { visitorId: id, userAgent: UA, now: 1_000_000 }
  );
  const row = db.prepare("SELECT traits FROM visit LIMIT 1").get() as { traits: string };
  assert.deepEqual(JSON.parse(row.traits), { tz: "Europe/Kyiv", scheme: "dark", vw: 1300, net: "4g" });
  assert.equal(getPeople(db)[0].events, 0);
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
