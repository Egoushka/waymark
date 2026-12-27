import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { parseCookieHeader, serializeCookie } from "../src/lib/cookies";
import { makeSessionToken, isValidSession, makeOwnerToken, isValidOwnerToken, verifyPassword } from "../src/lib/auth";

test("cookie header parsing and serializing", () => {
  const header = serializeCookie("wm_vid", "abc", { maxAge: 60, httpOnly: true, sameSite: "Lax", secure: true });
  assert.match(header, /^wm_vid=abc; Path=\/; Max-Age=60; SameSite=Lax; HttpOnly; Secure$/);
  assert.deepEqual(parseCookieHeader("a=1; b=hello%20world; c=x=y"), { a: "1", b: "hello world", c: "x=y" });
});

test("session tokens verify and expire", () => {
  const token = makeSessionToken(1_000_000);
  assert.equal(isValidSession(token, 1_000_000), true);
  assert.equal(isValidSession(`${token}x`, 1_000_000), false);
  assert.equal(isValidSession(token, 1_000_000 + 31 * 24 * 60 * 60 * 1000), false);
});

test("owner tokens round-trip and reject tampering", () => {
  const owner = makeOwnerToken();
  assert.equal(isValidOwnerToken(owner), true);
  assert.equal(isValidOwnerToken(`${owner}x`), false);
});

test("signed value binds its payload", () => {
  const sig = createHmac("sha256", process.env.AUTH_SECRET || "waymark-development-secret-change-me").update("owner:1").digest("base64url");
  assert.equal(isValidOwnerToken(`owner:1.${sig}`), true);
  assert.equal(isValidOwnerToken(`owner:2.${sig}`), false);
});

test("the printed password hash survives a .env file, and the old form still verifies", () => {
  const printed = execFileSync(process.execPath, ["scripts/hash-password.mjs", "correct horse"], { encoding: "utf8" }).trim();
  assert.doesNotMatch(printed, /[$\s#"'\\]/);
  assert.equal(verifyPassword("correct horse", printed), true);
  assert.equal(verifyPassword("wrong horse", printed), false);
  assert.equal(verifyPassword("correct horse", printed.replaceAll(":", "$")), true);
});
