import test from "node:test";
import assert from "node:assert/strict";
import headers from "next/headers";
import { renderToStaticMarkup } from "react-dom/server";
import { version } from "../package.json";
import { GET } from "../src/app/api/health/route";
import LoginPage from "../src/app/login/page";
import SettingsPage from "../src/app/settings/page";
import { makeSessionToken } from "../src/lib/auth";
import { handleMcpRequest } from "../src/lib/mcp";

test("public health reports the package version", async (t) => {
  t.mock.method(headers, "cookies", async () => ({ get: () => undefined }));
  const healthy = await GET();
  assert.equal(healthy.status, 200);
  assert.equal((await healthy.json()).version, version);
});

test("unavailable health reports the package version", async (t) => {
  t.mock.method(headers, "cookies", async () => {
    throw new Error("request unavailable");
  });
  const unavailable = await GET();
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).version, version);
});

test("MCP initialization reports the package version", async () => {
  const init = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" });
  const result = init.body?.result as { serverInfo: { version: string } };
  assert.equal(result.serverInfo.version, version);
});

test("login displays the package version", async (t) => {
  t.mock.method(headers, "cookies", async () => ({ get: () => undefined }));
  const login = await LoginPage({ searchParams: Promise.resolve({}) });
  assert.ok(renderToStaticMarkup(login).includes(`v${version}`));
});

test("settings display the package version", async (t) => {
  t.mock.method(headers, "cookies", async () => ({ get: () => ({ value: makeSessionToken() }) }));
  assert.ok(renderToStaticMarkup(await SettingsPage()).includes(version));
});
