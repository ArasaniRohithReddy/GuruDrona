import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import type { PluginBackendContext } from "learnharness-plugin-api";
import {
  DEFAULT_SETTINGS, LIMITS, languageCatalog, parseSettingChange, parseSettings,
  requireText, type Settings,
} from "./contract.ts";
import { runOnline, type RunRequest } from "./runner.ts";

const INSTRUCTIONS = `GuruDrona online coding: run pure language snippets in OnlineCompiler.io's sandbox when the learner has no local toolchain (or to show a result fast).
- gurudrona_run_code_online {language, code, input?} runs code remotely (guest mode by default: 20 runs/hour; the learner's free API key raises it to 100,000/month). Report stdout, stderr/compiler errors, exit code and status faithfully — never invent output.
- Remote code has NO network and CANNOT reach the learner's machine: localhost Floci labs, local files, and installed packages beyond the image are unreachable online. For anything touching Floci/localhost/files, run locally instead (coding-questions plugin, or gurudrona_run_command when enabled).
- Code sent here leaves the machine to a third-party service. Never send secrets, credentials, tokens, or personal data in code or stdin.
- gurudrona_code_languages lists supported languages/compiler ids (46 upstream; friendly names like python, cpp, java, go, rust, typescript, sql are accepted).`;

function textResult(text: string, details: Record<string, unknown> = {}) {
  return { content: [{ type: "text" as const, text }], details };
}

function recordOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected input object");
  return value as Record<string, unknown>;
}

function parseRunRequest(input: unknown): RunRequest {
  const a = recordOf(input);
  return {
    language: requireText(a.language, "language", 100),
    code: requireText(a.code, "code", LIMITS.maxCodeChars),
    input: a.input === undefined ? undefined : requireText(a.input, "input", LIMITS.maxInputChars, true),
  };
}

export function activate(ctx: PluginBackendContext): () => void {
  const settingsFile = path.join(ctx.dataDirectory, "settings.json");
  const credentialsFile = path.join(ctx.dataDirectory, "credentials.json");
  let settings: Settings;
  try { settings = parseSettings(JSON.parse(fs.readFileSync(settingsFile, "utf8"))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    settings = { ...DEFAULT_SETTINGS };
  }

  const readApiKey = (): string | undefined => {
    try {
      const parsed = JSON.parse(fs.readFileSync(credentialsFile, "utf8")) as { apiKey?: unknown };
      return typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : undefined;
    } catch { return undefined; }
  };

  const assertActive = () => { if (ctx.signal.aborted) throw new Error("GuruDrona online coding is disabled."); };
  const disposers: Array<() => void> = [];

  disposers.push(ctx.registerInstructions({ agents: ["prober", "teacher", "practice"], text: INSTRUCTIONS }));
  disposers.push(ctx.registerTools({
    agents: ["prober", "teacher", "practice"],
    create: () => [
      {
        name: "gurudrona_run_code_online",
        description: "Run a pure code snippet in the OnlineCompiler.io sandbox (46 languages, no network, fresh container per run) and return stdout/stderr/exit code. Guest mode works with zero setup (20 runs/hour); with the learner's free API key configured it uses 100,000 runs/month. Code leaves this machine — never send secrets. Cannot reach localhost/Floci — use local tools for that.",
        parameters: Type.Object({
          language: Type.String({ description: "Friendly name (python, cpp, java, go, rust, typescript, sql, …) or compiler id (python-3.14, g++-15, …)" }),
          code: Type.String({ description: "Source code to run" }),
          input: Type.Optional(Type.String({ description: "Standard input for the program" })),
        }),
        execute: async (_id: string, args: unknown, signal?: AbortSignal) => {
          assertActive();
          const request = parseRunRequest(args);
          const result = await runOnline(request, { settings, apiKey: readApiKey(), signal });
          const parts = [
            `provider=${result.provider} compiler=${result.compiler} status=${result.status} exit_code=${result.exitCode ?? "n/a"}${result.timeSec ? ` time=${result.timeSec}s` : ""}${result.truncated ? " [output truncated]" : ""}`,
            result.guestRunsLeft !== undefined ? `guest runs left this hour: ${result.guestRunsLeft}` : undefined,
            result.output && `--- stdout ---\n${result.output}`,
            result.error && `--- stderr/errors ---\n${result.error}`,
          ].filter(Boolean);
          return textResult(parts.join("\n"), { ...result });
        },
      },
      {
        name: "gurudrona_code_languages",
        description: "List languages available through the online runner, with friendly names and OnlineCompiler.io compiler ids.",
        parameters: Type.Object({}),
        execute: async () => {
          assertActive();
          const catalog = languageCatalog();
          const listing = catalog.map((l) => `${l.name} — ${l.label} (${l.compiler})`).join("\n");
          return textResult(`Online runner languages (friendly name → compiler id):\n${listing}\nRaw compiler ids from OnlineCompiler.io are also accepted.`, { count: catalog.length });
        },
      },
    ] as never,
  }));

  const handle = (name: string, fn: (input: unknown) => unknown) => { disposers.push(ctx.handle(name, fn)); };

  handle("get-settings", () => { assertActive(); return { ...settings, hasApiKey: Boolean(readApiKey()) }; });
  handle("set-setting", (input) => {
    assertActive();
    const { key, value } = parseSettingChange(input);
    const next = parseSettings({ ...settings, [key]: value });
    fs.mkdirSync(ctx.dataDirectory, { recursive: true });
    const temporary = path.join(ctx.dataDirectory, `.settings-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, JSON.stringify(next) + "\n", { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, settingsFile);
    } finally { fs.rmSync(temporary, { force: true }); }
    settings = next;
    return { ...settings, hasApiKey: Boolean(readApiKey()) };
  });
  handle("languages", () => { assertActive(); return { languages: languageCatalog() }; });
  handle("run-code", async (input) => {
    assertActive();
    const request = parseRunRequest(input);
    return runOnline(request, { settings, apiKey: readApiKey(), signal: ctx.signal });
  });

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    disposers.splice(0).forEach((d) => { try { d(); } catch { /* already gone */ } });
  };
}
