import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import type { PluginBackendContext } from "learnharness-plugin-api";
import {
  DEFAULT_SETTINGS, LIMITS, clampTimeout, optionalString, parseSettingChange,
  parseSettings, requireString, type Settings,
} from "./contract.ts";
import { resolveToolPath } from "./workspace.ts";
import { ask, bridgeStatus, spawnCollect, webFetch, webSearch } from "./opencode-client.ts";

const INSTRUCTIONS = `GuruDrona OpenCode bridge: you are connected to the learner's local OpenCode setup.
- Use gurudrona_web_search before answering current/external facts, and gurudrona_web_fetch to read a source page in full. Cite the URLs you actually fetched; never invent sources or results.
- Use gurudrona_read_file / gurudrona_write_file for learner files inside the configured workspace. Writes create parent folders; do not overwrite unless the task needs it.
- gurudrona_run_command is opt-in (plugin setting). When enabled, prefer it for lab CLIs (aws/az/gcloud against local Floci endpoints) with argument arrays — never shell strings.
- gurudrona_opencode_ask delegates a question to the learner's own OpenCode (CLI by default). Use it for a second opinion or heavy workspace research; its answer is OpenCode's, attribute it as such.
- gurudrona_opencode_status tells you whether OpenCode/the server is actually reachable. Check before claiming either works.
- If a tool reports missing CLI/keys/endpoints, say exactly what is missing and how to enable it (see docs/gurudrona.md). Never fabricate command output.`;

function textResult(text: string, details: Record<string, unknown> = {}) {
  return { content: [{ type: "text" as const, text }], details };
}

function argRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected tool arguments object");
  return value as Record<string, unknown>;
}

export function activate(ctx: PluginBackendContext): () => void {
  const file = path.join(ctx.dataDirectory, "settings.json");
  const credentialsFile = path.join(ctx.dataDirectory, "credentials.json");
  let settings: Settings;
  try {
    settings = parseSettings(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    settings = { ...DEFAULT_SETTINGS };
  }

  const readPassword = (): string | undefined => {
    try {
      const parsed = JSON.parse(fs.readFileSync(credentialsFile, "utf8")) as { serverPassword?: unknown };
      return typeof parsed.serverPassword === "string" && parsed.serverPassword ? parsed.serverPassword : undefined;
    } catch { return undefined; }
  };

  const assertActive = () => { if (ctx.signal.aborted) throw new Error("GuruDrona OpenCode bridge is disabled."); };
  const disposers: Array<() => void> = [];

  disposers.push(ctx.registerInstructions({ agents: ["prober", "teacher", "practice"], text: INSTRUCTIONS }));

  disposers.push(ctx.registerTools({
    agents: ["prober", "teacher", "practice"],
    create: () => [
      {
        name: "gurudrona_web_search",
        description: "Search the web for current/external facts. Uses EXA_API_KEY/TAVILY_API_KEY/BRAVE_SEARCH_API_KEY from the server environment when set, else a DuckDuckGo Lite fallback. Returns titles, URLs and snippets with the source used.",
        parameters: Type.Object({
          query: Type.String({ description: "Search query" }),
          maxResults: Type.Optional(Type.Number({ description: "1-20, default 5" })),
        }),
        execute: async (_id: string, args: unknown, signal?: AbortSignal) => {
          assertActive();
          const a = argRecord(args);
          const query = requireString(a.query, "query", 500);
          const maxResults = typeof a.maxResults === "number" ? Math.min(20, Math.max(1, Math.round(a.maxResults))) : undefined;
          const { source, results } = await webSearch(query, { maxResults, signal });
          const listing = results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`).join("\n");
          return textResult(`Web search (${source}) for: ${query}\n\n${listing}`, { source, count: results.length });
        },
      },
      {
        name: "gurudrona_web_fetch",
        description: "Fetch a URL and return readable text (HTML is stripped to text). Use after search to read a source in full.",
        parameters: Type.Object({
          url: Type.String({ description: "http(s) URL to fetch" }),
          maxChars: Type.Optional(Type.Number({ description: "Cap returned characters" })),
        }),
        execute: async (_id: string, args: unknown, signal?: AbortSignal) => {
          assertActive();
          const a = argRecord(args);
          const url = requireString(a.url, "url", 2_000);
          if (!/^https?:\/\//i.test(url)) throw new Error("url must be http(s)");
          const page = await webFetch(url, { maxChars: typeof a.maxChars === "number" ? a.maxChars : undefined, signal });
          const header = `${page.title ? `${page.title}\n` : ""}${page.url}${page.truncated ? "\n[truncated]" : ""}\n\n`;
          return textResult(header + page.text, { url: page.url, truncated: page.truncated });
        },
      },
      {
        name: "gurudrona_read_file",
        description: "Read a UTF-8 text file from the configured workspace (max 512 KiB returned). Refuses credential files.",
        parameters: Type.Object({ path: Type.String({ description: "Absolute path, or relative to the workspace root" }) }),
        execute: async (_id: string, args: unknown) => {
          assertActive();
          const a = argRecord(args);
          const resolved = resolveToolPath(settings.workspaceRoot, requireString(a.path, "path", 2_000));
          const stat = fs.statSync(resolved);
          if (!stat.isFile()) throw new Error(`Not a file: ${a.path}`);
          const buffer = fs.readFileSync(resolved);
          const capped = buffer.length > LIMITS.maxReadBytes;
          const text = buffer.subarray(0, LIMITS.maxReadBytes).toString("utf8");
          return textResult(text + (capped ? `\n…[truncated at ${LIMITS.maxReadBytes} bytes]` : ""), { path: resolved, truncated: capped });
        },
      },
      {
        name: "gurudrona_write_file",
        description: "Write a UTF-8 text file in the configured workspace, creating parent folders. Refuses credential files and (by default) overwrites.",
        parameters: Type.Object({
          path: Type.String({ description: "Absolute path, or relative to the workspace root" }),
          content: Type.String({ description: "File content" }),
          overwrite: Type.Optional(Type.Boolean({ description: "Replace an existing file (default false)" })),
        }),
        execute: async (_id: string, args: unknown) => {
          assertActive();
          const a = argRecord(args);
          const resolved = resolveToolPath(settings.workspaceRoot, requireString(a.path, "path", 2_000));
          const content = requireString(a.content, "content", LIMITS.maxWriteBytes);
          if (fs.existsSync(resolved) && a.overwrite !== true) throw new Error(`File exists (set overwrite=true to replace): ${a.path}`);
          fs.mkdirSync(path.dirname(resolved), { recursive: true });
          fs.writeFileSync(resolved, content, "utf8");
          return textResult(`Wrote ${content.length} characters to ${resolved}`, { path: resolved, bytes: Buffer.byteLength(content) });
        },
      },
      {
        name: "gurudrona_run_command",
        description: "Run a local command with an argument array (no shell). Opt-in via plugin settings. Use for lab CLIs such as aws/az/gcloud/docker against local endpoints. Output is capped.",
        parameters: Type.Object({
          command: Type.String({ description: "Executable name or path, e.g. aws, az, gcloud, docker" }),
          args: Type.Optional(Type.Array(Type.String(), { description: "Argument array" })),
          cwd: Type.Optional(Type.String({ description: "Working directory (inside workspace)" })),
          timeoutMs: Type.Optional(Type.Number({ description: "Timeout in milliseconds" })),
        }),
        execute: async (_id: string, args: unknown, signal?: AbortSignal) => {
          assertActive();
          if (!settings.allowRunCommand) {
            throw new Error("gurudrona_run_command is disabled. The learner can enable it in Settings → GuruDrona · OpenCode bridge → Allow run command.");
          }
          const a = argRecord(args);
          const command = requireString(a.command, "command", 500);
          if (/[\s;&|<>$`"'\\\n\r]/.test(command)) throw new Error("command must be a single executable, not a shell string");
          const argv = a.args === undefined ? [] : a.args;
          if (!Array.isArray(argv) || argv.some((v) => typeof v !== "string")) throw new Error("args must be an array of strings");
          const cwdArg = optionalString(a.cwd, "cwd", 2_000);
          const cwd = cwdArg ? resolveToolPath(settings.workspaceRoot, cwdArg) : (settings.workspaceRoot.trim() || undefined);
          const result = await spawnCollect(command, argv as string[], {
            cwd,
            timeoutMs: clampTimeout(a.timeoutMs, LIMITS.defaultCommandTimeoutMs),
            signal,
          });
          const out = result.stdout.slice(0, LIMITS.maxCommandOutputChars);
          const err = result.stderr.slice(0, LIMITS.maxCommandOutputChars);
          const body = [`$ ${command} ${argv.join(" ")}`, `exit=${result.code}`, out && `--- stdout ---\n${out}`, err && `--- stderr ---\n${err}`]
            .filter(Boolean).join("\n");
          return textResult(body, { exitCode: result.code });
        },
      },
      {
        name: "gurudrona_opencode_ask",
        description: "Ask the learner's own OpenCode (CLI by default, or a running opencode serve in server transport) a question and return its answer text. Attribute the answer to OpenCode.",
        parameters: Type.Object({ prompt: Type.String({ description: "Question/task for OpenCode" }) }),
        execute: async (_id: string, args: unknown, signal?: AbortSignal) => {
          assertActive();
          const a = argRecord(args);
          const prompt = requireString(a.prompt, "prompt", LIMITS.maxPromptChars);
          const result = await ask(settings, prompt, readPassword(), signal);
          return textResult(result.text, { transport: result.transport, sessionId: result.sessionId });
        },
      },
      {
        name: "gurudrona_opencode_status",
        description: "Report whether the OpenCode CLI and/or a local opencode serve are actually reachable, with versions/endpoints. Check before claiming OpenCode is available.",
        parameters: Type.Object({}),
        execute: async (_id: string, _args: unknown, signal?: AbortSignal) => {
          assertActive();
          const status = await bridgeStatus(settings, readPassword(), signal);
          return textResult(JSON.stringify(status, null, 2), { ...status });
        },
      },
    ] as never,
  }));

  const handle = (name: string, fn: (input: unknown) => unknown) => {
    disposers.push(ctx.handle(name, fn));
  };

  handle("get-settings", () => { assertActive(); return { ...settings }; });
  handle("set-setting", (input) => {
    assertActive();
    const { key, value } = parseSettingChange(input);
    const next = parseSettings({ ...settings, [key]: value });
    fs.mkdirSync(ctx.dataDirectory, { recursive: true });
    const temporary = path.join(ctx.dataDirectory, `.settings-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, JSON.stringify(next) + "\n", { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
    settings = next;
    return { ...settings };
  });
  handle("status", async () => { assertActive(); return bridgeStatus(settings, readPassword(), ctx.signal); });
  handle("ask", async (input) => {
    assertActive();
    const a = argRecord(input);
    const prompt = requireString(a.prompt, "prompt", LIMITS.maxPromptChars);
    return ask(settings, prompt, readPassword(), ctx.signal);
  });

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    disposers.splice(0).forEach((dispose) => { try { dispose(); } catch { /* already gone */ } });
  };
}
