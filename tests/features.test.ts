import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getBusinessOverview } from "../src/lib/business";
import { closeDbForTests, openDb } from "../src/lib/db";
import { handleMcpRequest } from "../src/lib/mcp";
import { getDb } from "../src/lib/db";
import { getPeople, getPerson } from "../src/lib/queries";
import { recordTrack } from "../src/lib/tracking";
import { readContentInventory } from "../src/lib/site";
import { createGithubIssue } from "../src/lib/writes";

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

test("mcp serves read-only tools to read callers and rejects writes", async () => {
  process.env.DATABASE_PATH = ":memory:";
  const init = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.status, 200);
  assert.equal((init.body?.result as { serverInfo: { name: string } }).serverInfo.name, "waymark");

  const list = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const names = (list.body?.result as { tools: { name: string }[] }).tools.map((tool) => tool.name);
  assert.ok(names.includes("overview"));
  assert.ok(names.includes("business_overview"));
  assert.ok(names.includes("site_health"));
  assert.ok(!names.includes("add_person_note"));
  assert.ok(!names.includes("create_github_issue"));

  const db = getDb();
  const visit = recordTrack(db, { t: "pageview", p: "/" }, { userAgent: UA, now: Date.now() });
  const person = getPeople(db)[0];
  assert.ok(person);
  assert.ok(visit.visitorId);

  const writeList = await handleMcpRequest({ jsonrpc: "2.0", id: 3, method: "tools/list" }, { canWrite: true });
  const writeNames = (writeList.body?.result as { tools: { name: string; annotations: { readOnlyHint: boolean } }[] }).tools;
  assert.ok(writeNames.some((tool) => tool.name === "add_person_note" && tool.annotations.readOnlyHint === false));

  const call = await handleMcpRequest({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "overview", arguments: { days: 7 } } });
  const payload = JSON.parse((call.body?.result as { content: { text: string }[] }).content[0].text) as { totals: { pageviews: number } };
  assert.equal(payload.totals.pageviews, 1);

  const denied = await handleMcpRequest({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: { name: "add_person_note", arguments: { personId: person.id, note: "nope", confirm: true } },
  });
  const deniedResult = denied.body?.result as { isError?: boolean; content: { text: string }[] };
  assert.equal(deniedResult.isError, true);
  assert.match(deniedResult.content[0].text, /Write access denied/);
  closeDbForTests();
});

test("mcp write tools add notes, set stage and create draft with confirmation", async () => {
  process.env.DATABASE_PATH = ":memory:";
  const root = mkdtempSync(path.join(tmpdir(), "waymark-writes-"));
  const previousSiteRepo = process.env.SITE_REPO_PATH;
  process.env.SITE_REPO_PATH = root;
  try {
    const db = getDb();
    recordTrack(db, { t: "pageview", p: "/postbox/" }, { userAgent: UA, now: 2_000_000 });
    const person = getPeople(db)[0];
    assert.ok(person);

    const unconfirmed = await handleMcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "add_person_note", arguments: { personId: person.id, note: "Call next week" } },
      },
      { canWrite: true }
    );
    const unconfirmedResult = unconfirmed.body?.result as { isError?: boolean; content: { text: string }[] };
    assert.equal(unconfirmedResult.isError, true);
    assert.match(unconfirmedResult.content[0].text, /confirmation/i);

    const note = await handleMcpRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "add_person_note", arguments: { personId: person.id, note: "Call next week", confirm: true } },
      },
      { canWrite: true }
    );
    assert.ok(!(note.body?.result as { isError?: boolean }).isError);

    const stage = await handleMcpRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "set_lead_stage", arguments: { personId: person.id, stage: "qualified", confirm: true } },
      },
      { canWrite: true }
    );
    assert.ok(!(stage.body?.result as { isError?: boolean }).isError);

    const badStage = await handleMcpRequest(
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "set_lead_stage", arguments: { personId: person.id, stage: "warmish", confirm: true } },
      },
      { canWrite: true }
    );
    assert.equal((badStage.body?.result as { isError?: boolean }).isError, true);

    const draft = await handleMcpRequest(
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "create_draft", arguments: { title: "New Post", body: "Hello world.", confirm: true } },
      },
      { canWrite: true }
    );
    const draftResult = draft.body?.result as { isError?: boolean; content: { text: string }[] };
    assert.ok(!draftResult.isError);
    const draftPayload = JSON.parse(draftResult.content[0].text) as { path: string; slug: string; published: boolean };
    assert.equal(draftPayload.path, "content/drafts/new-post.md");
    assert.equal(draftPayload.published, false);
    assert.match(readFileSync(path.join(root, draftPayload.path), "utf8"), /title: "New Post"/);

    const detail = getPerson(db, person.id);
    assert.equal(detail?.person.stage, "qualified");
    assert.equal(detail?.notes[0]?.body, "Call next week");
    assert.equal(detail?.notes.length, 1);
  } finally {
    if (previousSiteRepo === undefined) delete process.env.SITE_REPO_PATH;
    else process.env.SITE_REPO_PATH = previousSiteRepo;
    closeDbForTests();
    rmSync(root, { recursive: true, force: true });
  }
});

test("github issue write uses ghgate token and repo", async () => {
  const previousRepo = process.env.GITHUB_REPO;
  const previousToken = process.env.GHGATE_TOKEN;
  process.env.GITHUB_REPO = "Egoushka/personal-website";
  process.env.GHGATE_TOKEN = "ghgate-client-token";
  try {
    let seen: { url: string; init?: RequestInit } | null = null;
    const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      seen = { url: String(input), init };
      return new Response(
        JSON.stringify({ number: 42, html_url: "https://github.com/Egoushka/personal-website/issues/42", title: "Fix footer link" }),
        { status: 201, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    const issue = await createGithubIssue({ title: "Fix footer link", body: "The link 404s.", labels: ["site"] }, fakeFetch);
    assert.equal(issue.repo, "Egoushka/personal-website");
    assert.equal(issue.number, 42);
    assert.ok(seen);
    const call = seen as { url: string; init?: RequestInit };
    assert.equal(call.url, "https://api.github.com/repos/Egoushka/personal-website/issues");
    assert.equal(call.init?.method, "POST");
    const headers = call.init?.headers as Record<string, string>;
    assert.equal(headers.authorization, "Bearer ghgate-client-token");
    const body = JSON.parse(String(call.init?.body)) as { title: string; body: string; labels: string[] };
    assert.deepEqual(body, { title: "Fix footer link", body: "The link 404s.", labels: ["site"] });
  } finally {
    if (previousRepo === undefined) delete process.env.GITHUB_REPO;
    else process.env.GITHUB_REPO = previousRepo;
    if (previousToken === undefined) delete process.env.GHGATE_TOKEN;
    else process.env.GHGATE_TOKEN = previousToken;
  }
});
