import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { databasePath } from "./env";

export type Db = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS person (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  stage TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS person_note (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_person_note_person ON person_note(person_id);

CREATE TABLE IF NOT EXISTS visitor (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  browser TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  screen TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_visitor_person ON visitor(person_id);

CREATE TABLE IF NOT EXISTS identity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(kind, value)
);

CREATE INDEX IF NOT EXISTS idx_identity_person ON identity(person_id);

CREATE TABLE IF NOT EXISTS visit (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitor(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  entry_path TEXT NOT NULL DEFAULT '',
  exit_path TEXT NOT NULL DEFAULT '',
  referrer_domain TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  pageviews INTEGER NOT NULL DEFAULT 0,
  events INTEGER NOT NULL DEFAULT 0,
  traits TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_visit_visitor ON visit(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visit_last ON visit(last_at);

CREATE TABLE IF NOT EXISTS event (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL REFERENCES visitor(id) ON DELETE CASCADE,
  visit_id TEXT NOT NULL REFERENCES visit(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT '',
  props TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_event_ts ON event(ts);
CREATE INDEX IF NOT EXISTS idx_event_visitor ON event(visitor_id);
CREATE INDEX IF NOT EXISTS idx_event_visit ON event(visit_id);
CREATE INDEX IF NOT EXISTS idx_event_name ON event(name);

CREATE TABLE IF NOT EXISTS discarded (
  day TEXT NOT NULL,
  reason TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, reason)
);
`;

export function openDb(file: string = databasePath()): Db {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  const personColumns = db.prepare("PRAGMA table_info(person)").all() as { name: string }[];
  if (!personColumns.some((column) => column.name === "stage")) {
    db.exec("ALTER TABLE person ADD COLUMN stage TEXT NOT NULL DEFAULT ''");
  }
  const visitColumns = db.prepare("PRAGMA table_info(visit)").all() as { name: string }[];
  if (!visitColumns.some((column) => column.name === "traits")) {
    db.exec("ALTER TABLE visit ADD COLUMN traits TEXT NOT NULL DEFAULT '{}'");
  }
  return db;
}

type GlobalWithDb = typeof globalThis & { waymarkDb?: Db };

export function getDb(): Db {
  const globalForDb = globalThis as GlobalWithDb;
  globalForDb.waymarkDb ??= openDb();
  return globalForDb.waymarkDb;
}

export function closeDbForTests(): void {
  const globalForDb = globalThis as GlobalWithDb;
  globalForDb.waymarkDb?.close();
  delete globalForDb.waymarkDb;
}
