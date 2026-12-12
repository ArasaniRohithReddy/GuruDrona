import test from "node:test";
import assert from "node:assert/strict";
import { parseSettings, resolveCompiler } from "../src/contract.ts";
import { runOnline, type FetchFn } from "../src/runner.ts";

function fakeFetch(handler: (url: string, init?: RequestInit) => Response): { fetchFn: FetchFn; seen: Array<{ url: string; init?: RequestInit }> } {
  const seen: Array<{ url: string; init?: RequestInit }> = [];
  const fetchFn: FetchFn = async (input, init) => {
    seen.push({ url: String(input), init });
    return handler(String(input), init);
  };
  return { fetchFn, seen };
}

const okBody = JSON.stringify({
  output: "42\n", error: "", status: "success", exit_code: 0,
  signal: null, truncated: false, time: "0.0352", memory: "14604", total: "0.0586",
  guest: { runs_left_this_hour: 19 },
});

test("language resolution accepts friendly names and raw compiler ids, rejects junk", () => {
  assert.equal(resolveCompiler("python").compiler, "python-3.14");
  assert.equal(resolveCompiler("C++").compiler, "g++-15");
  assert.equal(resolveCompiler("nodejs-24").compiler, "nodejs-24");
  assert.throws(() => resolveCompiler("notalang"), /Unknown language/);
});

test("guest mode (auto without key) posts to /api/guest/run-code/ with no auth header", async () => {
  const { fetchFn, seen } = fakeFetch(() => new Response(okBody, { headers: { "content-type": "application/json" } }));
  const result = await runOnline(
    { language: "python", code: "print(6*7)" },
    { settings: parseSettings(null), fetchFn },
  );
  assert.equal(result.provider, "guest");
  assert.equal(result.output, "42\n");
  assert.equal(result.exitCode, 0);
  assert.equal(result.guestRunsLeft, 19);
  assert.match(seen[0]?.url ?? "", /\/api\/guest\/run-code\/$/);
  const headers = (seen[0]?.init?.headers ?? {}) as Record<string, string>;
  assert.equal(headers.Authorization, undefined);
  const body = JSON.parse(String(seen[0]?.init?.body)) as Record<string, unknown>;
  assert.equal(body.compiler, "python-3.14");
  assert.equal(body.code, "print(6*7)");
});

test("api mode (auto with key) posts to /api/run-code-sync/ with the key and stdin", async () => {
  const { fetchFn, seen } = fakeFetch(() => new Response(okBody, { headers: { "content-type": "application/json" } }));
  const result = await runOnline(
    { language: "cpp", code: "int main(){}", input: "hello stdin" },
    { settings: parseSettings(null), apiKey: "free-key-123", fetchFn },
  );
  assert.equal(result.provider, "api");
  assert.match(seen[0]?.url ?? "", /\/api\/run-code-sync\/$/);
  const headers = (seen[0]?.init?.headers ?? {}) as Record<string, string>;
  assert.equal(headers.Authorization, "free-key-123");
  const body = JSON.parse(String(seen[0]?.init?.body)) as Record<string, unknown>;
  assert.equal(body.compiler, "g++-15");
  assert.equal(body.input, "hello stdin");
});

test("provider=off refuses; provider=api without key explains credentials.json", async () => {
  const { fetchFn } = fakeFetch(() => new Response(okBody));
  await assert.rejects(
    runOnline({ language: "python", code: "x" }, { settings: parseSettings({ provider: "off" }), fetchFn }),
    /turned off/,
  );
  await assert.rejects(
    runOnline({ language: "python", code: "x" }, { settings: parseSettings({ provider: "api" }), fetchFn }),
    /credentials\.json/,
  );
});

test("HTTP errors map to actionable messages (401 bad key, 429 guest limit)", async () => {
  const denied = fakeFetch(() => new Response(JSON.stringify({ detail: "bad key" }), { status: 401 }));
  await assert.rejects(
    runOnline({ language: "python", code: "x" }, { settings: parseSettings(null), apiKey: "wrong", fetchFn: denied.fetchFn }),
    /rejected the API key/,
  );
  const limited = fakeFetch(() => new Response(JSON.stringify({ detail: "slow down" }), { status: 429 }));
  await assert.rejects(
    runOnline({ language: "python", code: "x" }, { settings: parseSettings({ provider: "guest" }), fetchFn: limited.fetchFn }),
    /20\/hour.*free API key/s,
  );
});

test("parseSettings validates provider/base/language/timeout", () => {
  const s = parseSettings({ provider: "api", apiBaseUrl: "https://example.test/api/", defaultLanguage: "go", timeoutMs: 999_999 });
  assert.equal(s.provider, "api");
  assert.equal(s.apiBaseUrl, "https://example.test/api");
  assert.equal(s.defaultLanguage, "go");
  assert.equal(s.timeoutMs, 120_000);
  assert.equal(parseSettings({ provider: "hax" }).provider, "auto");
  assert.equal(parseSettings({ defaultLanguage: "notalang" }).defaultLanguage, "python");
});
