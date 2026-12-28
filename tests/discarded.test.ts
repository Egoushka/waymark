import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/track/route";
import { OWNER_COOKIE, makeOwnerToken } from "../src/lib/auth";
import { closeDbForTests, getDb, openDb } from "../src/lib/db";
import { getOverview } from "../src/lib/queries";
import { countDiscarded, getDiscarded, recordTrack } from "../src/lib/tracking";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const DAY = 24 * 60 * 60 * 1000;

test("a bot hit is tallied by UTC day, a bot identify is not", () => {
  const db = openDb(":memory:");
  const now = Date.UTC(2026, 11, 21, 23, 59);
  recordTrack(db, { t: "pageview", p: "/" }, { userAgent: "curl/8.0", now });
  recordTrack(db, { t: "event", n: "x", p: "/" }, { userAgent: "curl/8.0", now });
  recordTrack(db, { t: "identify", email: "a@example.com" }, { userAgent: "curl/8.0", now });
  recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now });
  assert.deepEqual({ ...db.prepare("SELECT * FROM discarded").get() }, { day: "2026-12-21", reason: "bot", count: 2 });
  db.close();
});

test("discarded totals follow the selected window", () => {
  const db = openDb(":memory:");
  const midnight = Date.UTC(2026, 11, 21);
  countDiscarded(db, "owner", midnight - DAY);
  countDiscarded(db, "owner", midnight + 1);
  countDiscarded(db, "opted-out", midnight + 2);
  assert.deepEqual(getDiscarded(db, midnight, midnight + 3), { bot: 0, owner: 1, optedOut: 1 });
  // A window opening at Kyiv midnight (22:00 UTC the day before) does not take in that UTC day.
  assert.equal(getDiscarded(db, midnight - 2 * 60 * 60 * 1000, midnight + 3).owner, 1);
  // Just after that midnight the UTC day has not turned yet: show the running one.
  assert.equal(getDiscarded(db, midnight - 2 * 60 * 60 * 1000, midnight - 60 * 60 * 1000).owner, 1);
  assert.equal(getDiscarded(db, midnight - DAY, midnight + 3).owner, 2);
  assert.deepEqual(getOverview(db, 7, midnight + 3).notCounted, { bot: 0, owner: 2, optedOut: 1 });
  db.close();
});

test("the ingest route tallies what it answers 204 to and does not store", async () => {
  process.env.DATABASE_PATH = ":memory:";
  const post = async (headers: Record<string, string>, body: object = { t: "pageview", p: "/" }) => {
    const response = await POST(
      new Request("http://localhost:3000/api/track", { method: "POST", headers: { "user-agent": UA, ...headers }, body: JSON.stringify(body) })
    );
    assert.equal(response.status, 204);
  };
  const owner = `${OWNER_COOKIE}=${makeOwnerToken()}`;
  await post({ cookie: owner });
  await post({ cookie: "waymark-off=1" });
  await post({ cookie: "umami-off=1" });
  await post({ "user-agent": "Googlebot/2.1" });
  await post({ cookie: owner }, { t: "identify", email: "a@example.com" });
  await post({ cookie: "waymark-off=1" }, { t: "identify", email: "a@example.com" });
  await post({});

  assert.deepEqual(getDiscarded(getDb(), Date.now(), Date.now()), { bot: 1, owner: 1, optedOut: 2 });
  assert.equal((getDb().prepare("SELECT COUNT(*) AS n FROM event").get() as { n: number }).n, 1);
  closeDbForTests();
});
