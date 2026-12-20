import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { parseCookieHeader, serializeCookie } from "../src/lib/cookies";
import { makeSessionToken, isValidSession, makeOwnerToken, isValidOwnerToken, makeVisitorToken, readVisitorToken } from "../src/lib/auth";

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

test("owner and visitor tokens round-trip and reject tampering", () => {
  const owner = makeOwnerToken();
  assert.equal(isValidOwnerToken(owner), true);
  assert.equal(isValidOwnerToken(`${owner}x`), false);
  const visitor = makeVisitorToken("12345678-1234-1234-1234-123456789abc");
  assert.equal(readVisitorToken(visitor), "12345678-1234-1234-1234-123456789abc");
  assert.equal(readVisitorToken("12345678-1234-1234-1234-123456789abc.evil"), null);
});

test("signed value binds its payload", () => {
  const sig = createHmac("sha256", process.env.AUTH_SECRET || "waymark-development-secret-change-me").update("owner:1").digest("base64url");
  assert.equal(isValidOwnerToken(`owner:1.${sig}`), true);
  assert.equal(isValidOwnerToken(`owner:2.${sig}`), false);
});
