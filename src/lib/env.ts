import path from "node:path";

export function authSecret(): string {
  const value = process.env.AUTH_SECRET?.trim();
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production.");
  }
  return "waymark-development-secret-change-me";
}

export function adminPasswordHash(): string {
  return process.env.ADMIN_PASSWORD_HASH?.trim() ?? "";
}

export function siteOrigin(): string {
  return (process.env.SITE_ORIGIN?.trim() || "http://localhost:3000").replace(/\/$/, "");
}

export function sitePublicUrl(): string {
  return (process.env.SITE_PUBLIC_URL?.trim() || "https://hrabovskyi.online").replace(/\/$/, "");
}

export function siteRepoPath(): string {
  return process.env.SITE_REPO_PATH?.trim() || "";
}

export function mcpToken(): string {
  return process.env.MCP_TOKEN?.trim() || "";
}

export function mcpWriteToken(): string {
  return process.env.MCP_WRITE_TOKEN?.trim() || "";
}

export function githubRepo(): string {
  return process.env.GITHUB_REPO?.trim() || "";
}

export function cookieDomain(): string {
  return process.env.COOKIE_DOMAIN?.trim() ?? "";
}

export function databasePath(): string {
  const raw = process.env.DATABASE_PATH?.trim() || path.join("data", "waymark.db");
  return raw === ":memory:" ? raw : path.resolve(/*turbopackIgnore: true*/ raw);
}

export function cookieSecure(): boolean {
  const raw = process.env.COOKIE_SECURE?.trim();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV === "production";
}
