import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "learnharness-plugin-api";
import { DEFAULT_SETTINGS, languageCatalog, parseSettings, type Settings } from "./contract.ts";

type SettingsWithKey = Settings & { hasApiKey?: boolean };
type RunOutcome = {
  provider: string;
  compiler: string;
  output: string;
  error: string;
  status: string;
  exitCode: number | null;
  timeSec?: string;
  truncated: boolean;
  guestRunsLeft?: number;
};

const STARTER: Record<string, string> = {
  python: "for i in range(1, 6):\n    print(i * i)\n",
  javascript: "for (let i = 1; i <= 5; i++) console.log(i * i);\n",
  cpp: "#include <iostream>\nint main() {\n  for (int i = 1; i <= 5; i++) std::cout << i * i << '\\n';\n}\n",
  java: "public class Main {\n  public static void main(String[] args) {\n    for (int i = 1; i <= 5; i++) System.out.println(i * i);\n  }\n}\n",
  go: "package main\n\nimport \"fmt\"\n\nfunc main() {\n  for i := 1; i <= 5; i++ { fmt.Println(i * i) }\n}\n",
  sql: "CREATE TABLE t(x INTEGER);\nINSERT INTO t VALUES (1), (2), (3);\nSELECT x, x * x AS square FROM t;\n",
};

export function activate(ctx: PluginFrontendContext): () => void {
  let disposed = false;
  let current: SettingsWithKey = { ...DEFAULT_SETTINGS };
  let registration: PluginWidgetHandle<PluginSettingsSchema> | undefined;

  const rows = (settings: SettingsWithKey): PluginSettingsSchema["rows"] => [
    {
      key: "provider", type: "dropdown", label: "Online runner provider",
      description: settings.hasApiKey
        ? "auto uses your configured API key (100,000 runs/month free). guest needs no key (20 runs/hour)."
        : "auto = guest until you add a free API key (see below).",
      value: settings.provider,
      options: [
        { value: "auto", label: "Auto — API key if configured, else guest" },
        { value: "guest", label: "Guest — no key (20 runs/hour)" },
        { value: "api", label: "API key required" },
        { value: "off", label: "Off" },
      ],
      async onChange(value: string) {
        const accepted = (await ctx.call("set-setting", { key: "provider", value })) as SettingsWithKey;
        if (!disposed && !ctx.signal.aborted) { current = { ...current, ...parseSettings(accepted), hasApiKey: accepted.hasApiKey }; registration?.update({ rows: rows(current) }); }
      },
    },
    {
      key: "apiBaseUrl", type: "text", label: "OnlineCompiler.io API base URL",
      description: "Default https://api.onlinecompiler.io. Get a free key (100,000 runs/month, no card) at https://api.onlinecompiler.io/compilers/api-keys/ then put {\"apiKey\": \"…\"} in this plugin's credentials.json data file.",
      value: settings.apiBaseUrl,
      async onChange(value: string) {
        const accepted = (await ctx.call("set-setting", { key: "apiBaseUrl", value })) as SettingsWithKey;
        if (!disposed && !ctx.signal.aborted) { current = { ...current, ...parseSettings(accepted), hasApiKey: accepted.hasApiKey }; registration?.update({ rows: rows(current) }); }
      },
    },
    {
      key: "defaultLanguage", type: "text", label: "Default language",
      value: settings.defaultLanguage,
      async onChange(value: string) {
        const accepted = (await ctx.call("set-setting", { key: "defaultLanguage", value })) as SettingsWithKey;
        if (!disposed && !ctx.signal.aborted) { current = { ...current, ...parseSettings(accepted), hasApiKey: accepted.hasApiKey }; registration?.update({ rows: rows(current) }); }
      },
    },
    {
      key: "timeoutMs", type: "number", label: "Request timeout (ms)",
      value: settings.timeoutMs, min: 5_000, max: 120_000, step: 1_000,
      async onChange(value: number) {
        const accepted = (await ctx.call("set-setting", { key: "timeoutMs", value })) as SettingsWithKey;
        if (!disposed && !ctx.signal.aborted) { current = { ...current, ...parseSettings(accepted), hasApiKey: accepted.hasApiKey }; registration?.update({ rows: rows(current) }); }
      },
    },
  ];

  registration = ctx.registerSettings({ rows: rows(current) });
  void ctx.call<SettingsWithKey>("get-settings").then((loaded) => {
    if (disposed || ctx.signal.aborted) return;
    current = { ...parseSettings(loaded), hasApiKey: loaded.hasApiKey };
    registration?.update({ rows: rows(current) });
  }).catch(() => { /* defaults stand */ });

  const unregisterView = ctx.registerView({
    id: "coding",
    name: "GuruDrona · Online coding",
    mount(container, signal) {
      const disposers: Array<{ dispose(): void }> = [];
      const el = (tag: string, text?: string, style?: string) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (style) node.style.cssText = style;
        return node;
      };
      container.append(
        el("h2", "GuruDrona · Online coding"),
        el("p", "Run code in OnlineCompiler.io's sandbox (46 languages) — no local toolchain needed. Guest mode works instantly (20 runs/hour); add your own free API key (100,000 runs/month, no card — api.onlinecompiler.io/compilers/api-keys) in this plugin's credentials.json as {\"apiKey\": \"…\"} for the full quota. Code runs remotely with no network: it cannot reach localhost Floci labs or your files, and secrets must never be pasted here."),
      );

      const catalog = languageCatalog();
      const popular = ["python", "javascript", "typescript", "cpp", "c", "java", "go", "rust", "sql", "bash"];
      const options = [
        ...popular.map((name) => catalog.find((l) => l.name === name)).filter(Boolean),
        ...catalog.filter((l) => !popular.includes(l.name)),
      ].map((l) => ({ value: l!.name, label: l!.label }));

      let language = current.defaultLanguage;
      let code = STARTER[language] ?? STARTER.python!;
      let input = "";

      const langHost = el("div");
      container.append(langHost);
      const langWidget = ctx.ui.mountSelect(langHost, {
        label: "Language",
        value: language,
        options,
        onChange(value: string) {
          language = value;
          codeWidget.update({ value: STARTER[value] ?? "" });
          code = STARTER[value] ?? code;
        },
      }, { signal });
      disposers.push(langWidget);

      const codeHost = el("div");
      container.append(codeHost);
      const codeWidget = ctx.ui.mountTextarea(codeHost, {
        label: "Code",
        value: code,
        rows: 12,
        onChange(value: string) { code = value; },
      }, { signal });
      disposers.push(codeWidget);

      const inputHost = el("div");
      container.append(inputHost);
      disposers.push(ctx.ui.mountTextarea(inputHost, {
        label: "Standard input (optional)",
        value: input,
        rows: 3,
        placeholder: "Data fed to the program's stdin…",
        onChange(value: string) { input = value; },
      }, { signal }));

      const result = el("pre", "", "white-space:pre-wrap;border:1px solid var(--border);border-radius:8px;padding:12px;min-height:60px;");
      const runHost = el("div");
      container.append(runHost, result);
      disposers.push(ctx.ui.mountButton(runHost, {
        label: "Run online",
        async onClick() {
          if (!code.trim()) { result.textContent = "Write some code first."; return; }
          result.textContent = "Running in the OnlineCompiler.io sandbox…";
          try {
            const outcome = await ctx.call<RunOutcome>("run-code", { language, code, input: input || undefined });
            const head = `${outcome.provider} · ${outcome.compiler} · ${outcome.status} · exit ${outcome.exitCode ?? "n/a"}${outcome.timeSec ? ` · ${outcome.timeSec}s` : ""}${outcome.guestRunsLeft !== undefined ? ` · guest runs left: ${outcome.guestRunsLeft}` : ""}${outcome.truncated ? " · output truncated" : ""}`;
            result.textContent = [head, outcome.output && `--- stdout ---\n${outcome.output}`, outcome.error && `--- stderr/errors ---\n${outcome.error}`].filter(Boolean).join("\n");
          } catch (error) {
            result.textContent = `Run failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        },
      }, { signal }));

      container.append(el("p", "Tip: the teaching agents can also run snippets for you with gurudrona_run_code_online. For code that must touch your machine (Floci labs, local files), use the local coding-questions plugin and lab checkers instead."));

      return () => {
        disposers.forEach((d) => { try { d.dispose(); } catch { /* gone */ } });
        container.replaceChildren();
      };
    },
  });

  const unregisterAction = ctx.registerAction({
    id: "open-coding",
    name: "Open GuruDrona · Online coding",
    run: () => ctx.app.openView("coding"),
  });
  const unregisterPlacement = ctx.placeAction({ id: "sidebar-coding", actionId: "open-coding", location: "sidebar" });

  return () => {
    disposed = true;
    unregisterPlacement();
    unregisterAction();
    unregisterView();
    registration?.dispose();
  };
}
