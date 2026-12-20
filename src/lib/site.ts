import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export type ContentKind = "post" | "doc" | "draft";

export type ContentItem = {
  kind: ContentKind;
  slug: string;
  title: string;
  date: string;
  description: string;
  path: string;
  words: number;
};

export type ContentInventory = {
  available: boolean;
  root: string;
  items: ContentItem[];
  counts: { post: number; doc: number; draft: number };
};

type Frontmatter = { title?: string; date?: string; description?: string };

function frontmatter(source: string): { meta: Frontmatter; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return { meta: {}, body: source };
  const meta: Frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^(title|date|description):\s*(.*)$/.exec(line.trim());
    if (!pair) continue;
    let value = pair[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (pair[1] === "title") meta.title = value;
    else if (pair[1] === "date") meta.date = value;
    else if (pair[1] === "description") meta.description = value;
  }
  return { meta, body: source.slice(match[0].length) };
}

function markdownFiles(dir: string, recursive: boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (recursive) out.push(...markdownFiles(full, true));
    } else if (entry.endsWith(".md") && !entry.endsWith(".evidence.md")) {
      out.push(full);
    }
  }
  return out;
}

function makeItem(root: string, file: string, kind: ContentKind, slugFallback?: string): ContentItem {
  const source = readFileSync(file, "utf8");
  const { meta, body } = frontmatter(source);
  const rel = path.relative(root, file).split(path.sep).join("/");
  const base = path.basename(file, ".md");
  let slug = base === "index" && slugFallback ? slugFallback : base;
  if (kind === "doc") {
    const parts = rel.split("/");
    slug = parts.length >= 3 ? `${parts[2]}/${base === "index" ? parts[1] : base}` : base;
  }
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  return {
    kind,
    slug,
    title: meta.title || slug,
    date: meta.date || "",
    description: meta.description || "",
    path: rel,
    words,
  };
}

export function readContentInventory(root = process.env.SITE_REPO_PATH?.trim() || ""): ContentInventory {
  const resolved = root ? path.resolve(/*turbopackIgnore: true*/ root) : "";
  const base: ContentInventory = {
    available: false,
    root: resolved,
    items: [],
    counts: { post: 0, doc: 0, draft: 0 },
  };
  if (!resolved || !existsSync(resolved)) return base;

  const items: ContentItem[] = [];
  for (const file of markdownFiles(path.join(resolved, "content", "posts"), false)) {
    items.push(makeItem(resolved, file, "post"));
  }
  for (const file of markdownFiles(path.join(resolved, "content", "drafts"), false)) {
    items.push(makeItem(resolved, file, "draft"));
  }
  const docsDir = path.join(resolved, "content", "docs");
  for (const file of markdownFiles(docsDir, true)) {
    const parts = path.relative(resolved, file).split(path.sep);
    items.push(makeItem(resolved, file, "doc", parts[2]));
  }

  const counts = { post: 0, doc: 0, draft: 0 };
  for (const item of items) counts[item.kind]++;
  return { available: true, root: resolved, items, counts };
}

export type SiteProbe = {
  path: string;
  label: string;
  ok: boolean;
  status: number;
  ms: number;
  error?: string;
};

export type SiteHealth = {
  url: string;
  checkedAt: number;
  probes: SiteProbe[];
  status: {
    found: boolean;
    generated?: string;
    uptimeDays?: number;
    containers?: number;
    unhealthy?: number;
    stale?: boolean;
  };
  sitemapUrls?: number;
  deploy?: { at?: string; sha?: string; message?: string };
};

const PROBES: { path: string; label: string }[] = [
  { path: "/", label: "Home page" },
  { path: "/status.json", label: "Status feed" },
  { path: "/sitemap.xml", label: "Sitemap" },
  { path: "/feed.xml", label: "RSS feed" },
  { path: "/robots.txt", label: "Robots" },
  { path: "/pagefind/pagefind.js", label: "Search index" },
];

async function probe(base: string, pathName: string, label: string): Promise<{ probe: SiteProbe; body: string }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${base}${pathName}`, {
      signal: controller.signal,
      cache: "no-store",
      redirect: "follow",
      headers: { "user-agent": "Waymark/0.1 site check" },
    });
    const body = await response.text();
    return {
      probe: { path: pathName, label, ok: response.ok, status: response.status, ms: Date.now() - started },
      body,
    };
  } catch (error) {
    return {
      probe: {
        path: pathName,
        label,
        ok: false,
        status: 0,
        ms: Date.now() - started,
        error: error instanceof Error ? error.name : "fetch failed",
      },
      body: "",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkSiteHealth(baseUrl = process.env.SITE_PUBLIC_URL?.trim() || "https://hrabovskyi.online"): Promise<SiteHealth> {
  const base = baseUrl.replace(/\/$/, "");
  const results = await Promise.all(PROBES.map((item) => probe(base, item.path, item.label)));
  const checkedAt = Date.now();
  const statusBody = results.find((result) => result.probe.path === "/status.json")?.body ?? "";
  const health: SiteHealth = { url: base, checkedAt, probes: results.map((result) => result.probe), status: { found: false } };

  if (statusBody) {
    try {
      const data = JSON.parse(statusBody) as {
        generated?: string;
        uptimeDays?: number;
        containers?: number;
        unhealthy?: number;
        feed?: { rows?: { at?: string; sha?: string; message?: string }[] };
      };
      if (typeof data.generated === "string") {
        const ageHours = (checkedAt - Date.parse(data.generated)) / 36e5;
        health.status = {
          found: true,
          generated: data.generated,
          uptimeDays: typeof data.uptimeDays === "number" ? data.uptimeDays : undefined,
          containers: typeof data.containers === "number" ? data.containers : undefined,
          unhealthy: typeof data.unhealthy === "number" ? data.unhealthy : undefined,
          stale: !Number.isFinite(ageHours) || ageHours > 48,
        };
        const latest = data.feed?.rows?.[0];
        if (latest) health.deploy = { at: latest.at, sha: latest.sha, message: latest.message };
      }
    } catch {
      // keep status.found false on malformed JSON
    }
  }

  const sitemap = results.find((result) => result.probe.path === "/sitemap.xml")?.body ?? "";
  if (sitemap) health.sitemapUrls = (sitemap.match(/<loc>/g) ?? []).length;
  return health;
}
