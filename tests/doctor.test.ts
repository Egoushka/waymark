import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("doctor loads an optional .env without overriding shell settings", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "waymark-doctor-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../scripts/doctor.mjs", import.meta.url));
  const run = (env: NodeJS.ProcessEnv = { NODE_ENV: "test" }) =>
    execFileSync(process.execPath, [script], { cwd, env, encoding: "utf8", stdio: "pipe" });

  assert.match(run(), /doctor: ready/);
  writeFileSync(join(cwd, ".env"), 'DATABASE_PATH="local data/waymark.db"\n');
  assert.match(run(), /database local data\/waymark\.db/);
  assert.match(run({ NODE_ENV: "test", DATABASE_PATH: "shell.db" }), /database shell\.db/);
});
