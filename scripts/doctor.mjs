import { existsSync } from "node:fs";
import { join } from "node:path";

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
  if (existsSync(join(siteRepo, "content", "posts"))) lines.push(`content ${siteRepo}`);
  else warnings.push(`SITE_REPO_PATH is set but ${join(siteRepo, "content", "posts")} was not found.`);
} else {
  warnings.push("SITE_REPO_PATH is unset; the Content slice has no inventory.");
}

if (process.env.MCP_TOKEN?.trim()) lines.push("MCP token set");
else warnings.push("MCP_TOKEN is unset; /api/mcp allows only the signed-in owner.");

for (const line of lines) console.log(`ok   ${line}`);
for (const warning of warnings) console.warn(`warn ${warning}`);
for (const problem of problems) console.error(`fail ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("doctor: ready");
