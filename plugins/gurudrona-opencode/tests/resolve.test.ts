import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolveWin32Executable } from "../src/opencode-client.ts";

test("resolveWin32Executable is a no-op off Windows and for explicit paths", () => {
  if (process.platform !== "win32") {
    assert.equal(resolveWin32Executable("opencode", [], process.env), null);
  }
  assert.equal(resolveWin32Executable("C:\\tools\\opencode.exe", [], process.env), null);
  assert.equal(resolveWin32Executable("opencode.exe", [], process.env), null);
});

test("on Windows, a bare name found on PATH resolves to an existing executable", () => {
  if (process.platform !== "win32") return;
  // node itself is always on PATH when tests run under node.
  const resolved = resolveWin32Executable("node", ["--version"], process.env);
  assert.ok(resolved, "node should resolve on Windows PATH");
  assert.ok(fs.existsSync(resolved.file), `resolved file should exist: ${resolved.file}`);
  // A name that cannot exist anywhere must not fabricate a resolution.
  assert.equal(resolveWin32Executable("gurudrona-definitely-not-a-real-binary-xyz", [], process.env), null);
});
