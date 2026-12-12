import test from "node:test";
import assert from "node:assert/strict";
import { webFetch, webSearch, type FetchFn } from "../src/opencode-client.ts";

function fakeFetch(handler: (url: string, init?: RequestInit) => Response): FetchFn {
  return async (input, init) => handler(String(input), init);
}

test("webFetch strips HTML and truncates", async () => {
  const fetchFn = fakeFetch(() => new Response("<html><head><title>T</title></head><body><p>hello</p><script>x()</script></body></html>", {
    headers: { "content-type": "text/html" },
  }));
  const page = await webFetch("https://example.test/a", { fetchFn, maxChars: 100 });
  assert.equal(page.title, "T");
  assert.match(page.text, /hello/);
  assert.doesNotMatch(page.text, /x\(\)/);
});

test("webSearch uses EXA_API_KEY provider when set", async () => {
  let seenUrl = "";
  const fetchFn = fakeFetch((url) => {
    seenUrl = url;
    return new Response(JSON.stringify({ results: [{ title: "Docs", url: "https://example.test/docs", text: "snippet here" }] }), {
      headers: { "content-type": "application/json" },
    });
  });
  const out = await webSearch("floci s3", { fetchFn, env: { ...process.env, EXA_API_KEY: "test-key", TAVILY_API_KEY: undefined, BRAVE_SEARCH_API_KEY: undefined } });
  assert.equal(seenUrl, "https://api.exa.ai/search");
  assert.equal(out.source, "exa");
  assert.equal(out.results[0]?.url, "https://example.test/docs");
  assert.match(out.results[0]?.snippet ?? "", /snippet here/);
});

test("webSearch falls back to DuckDuckGo Lite parsing without keys", async () => {
  const html = `<table><tr><td><a class="result-link" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.test%2Fx&amp;rut=1">Result &amp; One</a></td></tr><tr><td class="result-snippet">first snippet</td></tr></table>`;
  const fetchFn = fakeFetch(() => new Response(html, { headers: { "content-type": "text/html" } }));
  const out = await webSearch("anything", { fetchFn, env: { ...process.env, EXA_API_KEY: undefined, TAVILY_API_KEY: undefined, BRAVE_SEARCH_API_KEY: undefined } });
  assert.equal(out.source, "duckduckgo-lite");
  assert.equal(out.results[0]?.url, "https://example.test/x");
  assert.match(out.results[0]?.title ?? "", /Result & One/);
});
