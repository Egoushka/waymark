import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getBusinessOverview } from "../src/lib/business";
import { closeDbForTests, openDb } from "../src/lib/db";
import { handleMcpRequest } from "../src/lib/mcp";
import { getDb } from "../src/lib/db";
import { recordTrack } from "../src/lib/tracking";
import { readContentInventory } from "../src/lib/site";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";

test("business overview follows waitlist funnel and price answers", () => {
  const db = openDb(":memory:");
  const visit = recordTrack(db, { t: "pageview", p: "/postbox/" }, { userAgent: UA, now: 1_000_000 });
  recordTrack(db, { t: "identify", email: "lead@example.com" }, { visitorId: visit.visitorId, userAgent: UA, now: 1_010_000 });
  recordTrack(db, { t: "event", n: "waitlist-view", p: "/postbox/", props: { product: "postbox" } }, { visitorId: visit.visitorId, userAgent: UA, now: 1_020_000 });
  recordTrack(db, { t: "event", n: "waitlist-submit", p: "/postbox/", props: { product: "postbox" } }, { visitorId: visit.visitorId, userAgent: UA, now: 1_030_000 });
  recordTrack(db, { t: "event", n: "waitlist-signup", p: "/postbox/", props: { product: "postbox" } }, { visitorId: visit.visitorId, userAgent: UA, now: 1_040_000 });
  recordTrack(db, { t: "event", n: "waitlist-pay", p: "/postbox/", props: { product: "postbox", answer: "$9/mo" } }, { visitorId: visit.visitorId, userAgent: UA, now: 1_050_000 });

  const data = getBusinessOverview(db, 30, 1_060_000);
  const postbox = data.products.find((product) => product.key === "postbox");
  assert.ok(postbox);
  assert.deepEqual(postbox.steps.map((step) => step.people), [1, 1, 1, 1, 1]);
  assert.deepEqual(postbox.priceAnswers, ["$9/mo"]);
  assert.equal(data.leads.length, 1);
  assert.equal(data.leads[0].email, "lead@example.com");
  assert.equal(data.totals.confirmed, 1);
  assert.equal(data.totals.priceAnswers, 1);
  db.close();
});

test("content inventory reads posts, drafts and docs without evidence files", () => {
  const root = mkdtempSync(path.join(tmpdir(), "waymark-content-"));
  try {
    mkdirSync(path.join(root, "content", "posts"), { recursive: true });
    mkdirSync(path.join(root, "content", "drafts"), { recursive: true });
    mkdirSync(path.join(root, "content", "docs", "otel"), { recursive: true });
    writeFileSync(
      path.join(root, "content", "posts", "hello.md"),
      '---\ntitle: "Hello"\ndate: "2026-12-01"\ndescription: "A post"\n---\n\nOne two three.\n'
    );
    writeFileSync(path.join(root, "content", "drafts", "draft.md"), "---\ntitle: Draft\n---\n\nDraft body.\n");
    writeFileSync(path.join(root, "content", "drafts", "draft.evidence.md"), "evidence only\n");
    writeFileSync(path.join(root, "content", "docs", "otel", "index.md"), "---\ntitle: Otel docs\n---\n\nDocs.\n");
    writeFileSync(path.join(root, "content", "docs", "otel", "start.md"), "---\ntitle: Start\n---\n\nStart.\n");

    const inventory = readContentInventory(root);
    assert.equal(inventory.available, true);
    assert.deepEqual(inventory.counts, { post: 1, doc: 2, draft: 1 });
    const post = inventory.items.find((item) => item.kind === "post");
    assert.equal(post?.title, "Hello");
    assert.equal(post?.date, "2026-12-01");
    assert.equal(post?.words, 3);
    assert.ok(inventory.items.some((item) => item.kind === "doc" && item.slug === "otel/start"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("mcp initializes, lists read-only tools and answers a call", async () => {
  process.env.DATABASE_PATH = ":memory:";
  const init = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.status, 200);
  assert.equal((init.body?.result as { serverInfo: { name: string } }).serverInfo.name, "waymark");

  const list = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const names = (list.body?.result as { tools: { name: string }[] }).tools.map((tool) => tool.name);
  assert.ok(names.includes("overview"));
  assert.ok(names.includes("business_overview"));
  assert.ok(names.includes("site_health"));

  const db = getDb();
  recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now: Date.now() });
  const call = await handleMcpRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "overview", arguments: { days: 7 } } });
  const payload = JSON.parse((call.body?.result as { content: { text: string }[] }).content[0].text) as { totals: { pageviews: number } };
  assert.equal(payload.totals.pageviews, 1);
  closeDbForTests();
});
