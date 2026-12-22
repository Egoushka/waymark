// Import a Umami export (scripts/umami-export.sql) into Waymark. Dry run unless --apply is given.
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { importUmami, parseUmamiExport } from "../src/lib/umami-import.ts";

const USAGE = `Usage: node scripts/import-umami.mjs <export.ndjson | -> [options]
  --apply              write (default: dry run, rolled back); backs the database up first
  --website <uuid>     Umami website to import, when the export holds several
  --until <ISO time>   skip everything at or after this time (start of side-by-side recording)
  --site-host <host>   your site's host (default: from SITE_ORIGIN)
  --db <file>          Waymark database (default: DATABASE_PATH or data/waymark.db)`;

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: "boolean", default: false },
      website: { type: "string" },
      until: { type: "string" },
      "site-host": { type: "string" },
      db: { type: "string" },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help || positionals.length !== 1) {
    console.log(USAGE);
    process.exitCode = values.help ? 0 : 2;
    return;
  }

  const file = values.db || process.env.DATABASE_PATH?.trim() || "data/waymark.db";
  if (!existsSync(file)) throw new Error(`No database at ${file}. Start Waymark once, or pass --db.`);

  let until;
  if (values.until) {
    until = Date.parse(values.until);
    if (!Number.isFinite(until)) throw new Error("--until is not a date.");
  }
  const origin = process.env.SITE_ORIGIN?.trim();
  const siteHost = values["site-host"] || (origin ? new URL(origin).hostname : "");
  if (!siteHost) throw new Error("Set SITE_ORIGIN or pass --site-host.");

  const data = parseUmamiExport(readFileSync(positionals[0] === "-" ? 0 : positionals[0], "utf8"));
  const db = new DatabaseSync(file);
  try {
    // derive: wait up to 30 seconds for Waymark's writer to release the database during a one-off interactive import
    db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 30000;");
    const options = { siteHost, websiteId: values.website, until };
    let report = importUmami(db, data, options);
    const changes = Object.values(report.added).some((n) => n > 0);
    if (values.apply && changes) {
      const backup = `${file}.pre-umami-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      db.prepare("VACUUM INTO ?").run(backup);
      console.error(`Backup written to ${backup}`);
      report = importUmami(db, data, { ...options, apply: true });
    }
    console.log(JSON.stringify(report, null, 2));
    if (!values.apply) console.error("Dry run: nothing was written. Re-run with --apply to import.");
    else if (!changes) console.error("Nothing new to import; the database was not changed.");
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error(`import-umami: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
