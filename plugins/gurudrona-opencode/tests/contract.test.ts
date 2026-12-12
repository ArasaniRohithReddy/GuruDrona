import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { DEFAULT_SETTINGS, isCredentialPath, parseSettings } from "../src/contract.ts";
import { resolveToolPath } from "../src/workspace.ts";
import { extractMessageText, htmlToText, parseRunJsonOutput } from "../src/opencode-client.ts";

test("parseSettings keeps defaults for junk and normalizes the server URL", () => {
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings("nope"), DEFAULT_SETTINGS);
  const parsed = parseSettings({ serverUrl: "http://localhost:4096///", transport: "server", allowRunCommand: true, askTimeoutMs: 999_999 });
  assert.equal(parsed.serverUrl, "http://localhost:4096");
  assert.equal(parsed.transport, "server");
  assert.equal(parsed.allowRunCommand, true);
  assert.equal(parsed.askTimeoutMs, 600_000);
  assert.equal(parseSettings({ serverUrl: "ftp://x" }).serverUrl, DEFAULT_SETTINGS.serverUrl);
});

test("credential paths are refused on both separator styles", () => {
  assert.equal(isCredentialPath("/data/credentials.json"), true);
  assert.equal(isCredentialPath("C:\\data\\my-credentials.json"), true);
  assert.equal(isCredentialPath("/data/notes.md"), false);
});

test("workspace root confines relative and absolute escapes", () => {
  const root = path.resolve("tmp-workspace-root");
  assert.equal(resolveToolPath(root, "a/b.txt"), path.join(root, "a", "b.txt"));
  assert.throws(() => resolveToolPath(root, "../escape.txt"), /escapes/);
  assert.throws(() => resolveToolPath(root, "credentials.json"), /Refusing credential/);
  assert.throws(() => resolveToolPath(root, path.join(path.dirname(root), "outside.txt")), /escapes/);
});

test("parseRunJsonOutput concatenates text parts from `opencode run --format json`", () => {
  const stdout = [
    JSON.stringify({ type: "step_start", sessionID: "ses_1", part: { type: "step-start" } }),
    JSON.stringify({ type: "text", sessionID: "ses_1", part: { type: "text", text: "po" } }),
    "not json at all",
    JSON.stringify({ type: "text", sessionID: "ses_1", part: { type: "text", text: "ng" } }),
    JSON.stringify({ type: "step_finish", sessionID: "ses_1", part: { type: "step-finish", reason: "stop" } }),
  ].join("\n");
  assert.deepEqual(parseRunJsonOutput(stdout), { text: "pong", sessionId: "ses_1" });
});

test("extractMessageText finds nested text parts (server transport)", () => {
  const payload = { info: { role: "assistant" }, parts: [{ type: "text", text: "hel" }, { type: "step-start" }, { type: "text", text: "lo" }] };
  assert.equal(extractMessageText(payload), "hello");
  assert.equal(extractMessageText(null), "");
});

test("htmlToText strips scripts and keeps paragraphs", () => {
  const { title, text } = htmlToText("<html><head><title> Hi  there </title><style>x{}</style></head><body><script>bad()</script><p>One&nbsp;two &amp; three</p><p>Four</p></body></html>");
  assert.equal(title, "Hi there");
  assert.match(text, /One two & three/);
  assert.match(text, /Four/);
  assert.doesNotMatch(text, /bad\(\)/);
});
