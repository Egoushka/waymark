import { accessSync, constants, existsSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env")) process.loadEnvFile();

const problems = [];
const warnings = [];
const lines = [];

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 5)) problems.push(`Node ${process.versions.node} is too old; need 22.5+ for node:sqlite.`);
else lines.push(`node ${process.versions.node}`);

const production = process.env.NODE_ENV === "production";
const authSecret = process.env.AUTH_SECRET?.trim() || "";
if (!authSecret) {
  if (production) problems.push("AUTH_SECRET is required in production.");
  else warnings.push("AUTH_SECRET is unset; using the development secret.");
} else if (authSecret.length < 24) {
  warnings.push("AUTH_SECRET is short; use at least 24 random characters.");
} else lines.push("AUTH_SECRET set");

if (!process.env.ADMIN_PASSWORD_HASH?.trim()) {
  if (production) problems.push("ADMIN_PASSWORD_HASH is required in production. Run: npm run hash-password -- <password>");
  else warnings.push("ADMIN_PASSWORD_HASH is unset; login is disabled.");
} else lines.push("ADMIN_PASSWORD_HASH set");

const dataPath = process.env.DATABASE_PATH?.trim() || "data/waymark.db";
lines.push(`database ${dataPath}`);

const siteRepo = process.env.SITE_REPO_PATH?.trim() || "";
if (siteRepo) {
  if (existsSync(join(siteRepo, "content", "posts"))) {
    lines.push(`content ${siteRepo}`);
    try {
      accessSync(siteRepo, constants.W_OK);
    } catch {
      warnings.push("SITE_REPO_PATH is not writable; create_draft will fail.");
    }
  } else warnings.push(`SITE_REPO_PATH is set but ${join(siteRepo, "content", "posts")} was not found.`);
} else {
  warnings.push("SITE_REPO_PATH is unset; the Content slice has no inventory and create_draft is disabled.");
}

const mcpRead = process.env.MCP_TOKEN?.trim() || "";
const mcpWrite = process.env.MCP_WRITE_TOKEN?.trim() || "";
if (mcpRead) lines.push("MCP read token set");
else warnings.push("MCP_TOKEN is unset; bearer reads are disabled.");
if (mcpWrite) {
  if (mcpWrite === mcpRead) warnings.push("MCP_WRITE_TOKEN equals MCP_TOKEN; use separate tokens.");
  else lines.push("MCP write token set");
} else {
  warnings.push("MCP_WRITE_TOKEN is unset; bearer write tools are disabled (owner session can still write).");
}

if (process.env.GHGATE_TOKEN?.trim()) lines.push("ghgate token set");
else warnings.push("GHGATE_TOKEN is unset; create_github_issue is disabled.");
if (process.env.GITHUB_REPO?.trim()) lines.push(`GitHub repo ${process.env.GITHUB_REPO.trim()}`);
else warnings.push("GITHUB_REPO is unset; create_github_issue is disabled.");
if (mcpWrite && process.env.GHGATE_TOKEN?.trim()) {
  if (!process.env.HTTPS_PROXY?.trim() && !process.env.https_proxy?.trim()) warnings.push("HTTPS_PROXY is unset; GitHub writes cannot reach ghgate.");
  if (process.env.NODE_USE_ENV_PROXY !== "1") warnings.push("NODE_USE_ENV_PROXY is not 1; Node will not send GitHub writes through ghgate.");
  if (!process.env.NODE_EXTRA_CA_CERTS?.trim()) warnings.push("NODE_EXTRA_CA_CERTS is unset; ghgate's CA will not be trusted.");
}

for (const line of lines) console.log(`ok   ${line}`);
for (const warning of warnings) console.warn(`warn ${warning}`);
for (const problem of problems) console.error(`fail ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("doctor: ready");
