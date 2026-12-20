import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Db } from "./db";
import { githubRepo } from "./env";

export const LEAD_STAGES = ["new", "contacted", "qualified", "waitlist", "customer", "dropped"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export function isLeadStage(value: unknown): value is LeadStage {
  return typeof value === "string" && (LEAD_STAGES as readonly string[]).includes(value);
}

export function addPersonNote(db: Db, personId: string, note: string, now = Date.now()) {
  const clean = note.trim().slice(0, 2000);
  if (!clean) throw new Error("Note is empty.");
  const person = db.prepare("SELECT id FROM person WHERE id = ?").get(personId);
  if (!person) throw new Error(`Person ${personId} not found.`);
  const result = db.prepare("INSERT INTO person_note (person_id, body, created_at) VALUES (?, ?, ?)").run(personId, clean, now);
  return { id: Number(result.lastInsertRowid), personId, note: clean, createdAt: now };
}

export function setLeadStage(db: Db, personId: string, stage: string) {
  if (!isLeadStage(stage)) throw new Error(`Stage must be one of: ${LEAD_STAGES.join(", ")}.`);
  const result = db.prepare("UPDATE person SET stage = ? WHERE id = ?").run(stage, personId);
  if (Number(result.changes) === 0) throw new Error(`Person ${personId} not found.`);
  return { personId, stage };
}

function cleanLine(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function quote(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function createDraft(
  root: string,
  input: { title: string; slug?: string; description?: string; body: string; date?: string },
  now = new Date()
) {
  const base = path.resolve(/*turbopackIgnore: true*/ root || "");
  if (!root.trim()) throw new Error("SITE_REPO_PATH is not configured.");
  const title = cleanLine(input.title, 200);
  if (!title) throw new Error("Title is required.");
  const description = cleanLine(input.description ?? "", 500);
  const body = input.body.trim();
  if (!body) throw new Error("Body is required.");
  if (body.length > 200_000) throw new Error("Body is too long (200,000 characters max).");
  const slug = input.slug ? input.slug.trim().toLowerCase() : slugify(title);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Slug must be lowercase words separated by hyphens.");
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : now.toISOString().slice(0, 10);
  const dir = path.join(base, "content", "drafts");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${slug}.md`);
  const relative = path.posix.join("content", "drafts", `${slug}.md`);
  const content = `---\ntitle: "${quote(title)}"\ndate: "${date}"\ndescription: "${quote(description)}"\n---\n\n${body}\n`;
  try {
    writeFileSync(file, content, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") {
      throw new Error(`Draft ${relative} already exists. Pick another slug.`);
    }
    throw error;
  }
  return { path: relative, slug, title, date, words: body.split(/\s+/).length, published: false };
}

export async function createGithubIssue(
  input: { title: string; body: string; labels?: string[] },
  fetchImpl: typeof fetch = fetch
) {
  const repo = githubRepo();
  if (!repo) throw new Error("GITHUB_REPO is not configured.");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error("GITHUB_REPO must be owner/name.");
  // GitHub writes go through ghgate. Use its client token; ghgate replaces it with the real credential.
  const token = process.env.GHGATE_TOKEN?.trim() || "";
  if (!token) throw new Error("GHGATE_TOKEN is not configured; GitHub writes go through ghgate with a client token.");
  if (fetchImpl === globalThis.fetch) {
    const proxy = process.env.HTTPS_PROXY?.trim() || process.env.https_proxy?.trim() || "";
    if (!proxy) throw new Error("HTTPS_PROXY is not configured; GitHub writes must go through ghgate.");
    if (process.env.NODE_USE_ENV_PROXY !== "1" && !process.execArgv.includes("--use-env-proxy")) {
      throw new Error("NODE_USE_ENV_PROXY=1 is required so Node sends GitHub writes through ghgate.");
    }
  }
  const title = cleanLine(input.title, 200);
  if (!title) throw new Error("Issue title is required.");
  const body = input.body.trim().slice(0, 30_000);
  if (!body) throw new Error("Issue body is required.");
  const labels = (input.labels ?? []).map((label) => cleanLine(label, 50)).filter(Boolean).slice(0, 10);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "waymark/0.2",
        "x-github-api-version": "2022-11-28",
      },
      body: JSON.stringify({ title, body, ...(labels.length ? { labels } : {}) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`GitHub ${response.status}: ${text.slice(0, 500)}`);
    const issue = JSON.parse(text) as { number: number; html_url: string; title: string };
    return { repo, number: issue.number, url: issue.html_url, title: issue.title };
  } finally {
    clearTimeout(timer);
  }
}
