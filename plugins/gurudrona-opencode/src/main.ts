import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "learnharness-plugin-api";
import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./contract.ts";

type Status = {
  transport: string;
  serverUrl: string;
  opencodeBin: string;
  cliAvailable: boolean;
  cliVersion?: string;
  serverReachable: boolean;
  serverDetail: string;
};

export function activate(ctx: PluginFrontendContext): () => void {
  let disposed = false;
  let current: Settings = { ...DEFAULT_SETTINGS };
  let registration: PluginWidgetHandle<PluginSettingsSchema> | undefined;

  const rows = (settings: Settings): PluginSettingsSchema["rows"] => [
    {
      key: "transport", type: "dropdown", label: "OpenCode transport",
      description: "CLI (opencode run) works with OpenCode v2 today. Server talks to a running `opencode serve` (v1-shaped API).",
      value: settings.transport,
      options: [
        { value: "cli", label: "CLI — opencode run (default)" },
        { value: "server", label: "Server — opencode serve" },
      ],
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "transport", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "opencodeBin", type: "text", label: "OpenCode binary",
      value: settings.opencodeBin,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "opencodeBin", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "serverUrl", type: "text", label: "OpenCode server URL",
      description: "Used in Server transport. For a password-protected server, put {\"serverPassword\": \"…\"} in this plugin's credentials.json data file.",
      value: settings.serverUrl,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "serverUrl", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "workspaceRoot", type: "text", label: "Workspace root (blank = app working directory)",
      description: "File tools (read/write/run cwd) stay inside this folder when set.",
      value: settings.workspaceRoot,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "workspaceRoot", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "allowRunCommand", type: "toggle", label: "Allow the teacher to run commands (gurudrona_run_command)",
      description: "Runs local programs with your permissions, no shell. Leave off unless your labs need it.",
      value: settings.allowRunCommand,
      async onChange(value: boolean) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "allowRunCommand", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "askTimeoutMs", type: "number", label: "Ask timeout (ms)",
      value: settings.askTimeoutMs, min: 5_000, max: 600_000, step: 1_000,
      async onChange(value: number) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "askTimeoutMs", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
  ];

  registration = ctx.registerSettings({ rows: rows(current) });
  void ctx.call<Settings>("get-settings").then((loaded) => {
    if (disposed || ctx.signal.aborted) return;
    current = parseSettings(loaded);
    registration?.update({ rows: rows(current) });
  }).catch(() => { /* settings page still opens with defaults */ });

  const unregisterView = ctx.registerView({
    id: "opencode",
    name: "GuruDrona · OpenCode",
    mount(container, signal) {
      const disposers: Array<{ dispose(): void }> = [];
      const el = (tag: string, text?: string, style?: string) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (style) node.style.cssText = style;
        return node;
      };
      container.append(
        el("h2", "GuruDrona · OpenCode bridge"),
        el("p", "Your local OpenCode, wired into teaching: the agent can search the web, fetch pages, read/write workspace files, run lab commands (when you enable it), and ask OpenCode itself. Nothing here needs a cloud account for OpenCode — it uses your installed CLI."),
      );

      const statusBox = el("pre", "Checking OpenCode…", "white-space:pre-wrap;border:1px solid var(--border);border-radius:8px;padding:12px;");
      container.append(el("h3", "Status"), statusBox);
      const refresh = async () => {
        statusBox.textContent = "Checking…";
        try {
          const status = await ctx.call<Status>("status");
          statusBox.textContent =
            `Transport: ${status.transport}\n` +
            `CLI (${status.opencodeBin}): ${status.cliAvailable ? `available${status.cliVersion ? ` — ${status.cliVersion}` : ""}` : "NOT FOUND on PATH"}\n` +
            `Server (${status.serverUrl}): ${status.serverReachable ? "reachable" : "not reachable"} — ${status.serverDetail}`;
        } catch (error) {
          statusBox.textContent = `Status check failed: ${error instanceof Error ? error.message : String(error)}`;
        }
      };
      const refreshHost = el("div");
      container.append(refreshHost);
      disposers.push(ctx.ui.mountButton(refreshHost, { label: "Refresh status", onClick: () => void refresh() }, { signal }));
      void refresh();

      container.append(el("h3", "Ask OpenCode"));
      const composerHost = el("div");
      const answerHost = el("div");
      container.append(composerHost, answerHost);
      const answer = el("pre", "", "white-space:pre-wrap;border:1px solid var(--border);border-radius:8px;padding:12px;");
      answerHost.append(answer);
      let draft = "";
      disposers.push(ctx.ui.mountTextarea(composerHost, {
        label: "Question for OpenCode",
        value: draft,
        placeholder: "e.g. Explain SQS visibility timeout with a diagram-worthy example…",
        rows: 4,
        onChange(value: string) { draft = value; },
      }, { signal }));
      const askHost = el("div");
      container.append(askHost);
      disposers.push(ctx.ui.mountButton(askHost, {
        label: "Ask OpenCode",
        async onClick() {
          if (!draft.trim()) { answer.textContent = "Write a question first."; return; }
          answer.textContent = "Asking OpenCode… (CLI calls can take a while… while the model works)";
          try {
            const result = await ctx.call<{ text: string; transport: string }>("ask", { prompt: draft });
            answer.textContent = result.text;
          } catch (error) {
            answer.textContent = `OpenCode ask failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        },
      }, { signal }));

      container.append(
        el("h3", "Tools given to the teaching agents"),
        el("p", "gurudrona_web_search · gurudrona_web_fetch · gurudrona_read_file · gurudrona_write_file · gurudrona_run_command (opt-in) · gurudrona_opencode_ask · gurudrona_opencode_status — for the prober, teacher and practice agents."),
      );

      return () => {
        disposers.forEach((d) => { try { d.dispose(); } catch { /* gone */ } });
        container.replaceChildren();
      };
    },
  });

  const unregisterAction = ctx.registerAction({
    id: "open-opencode",
    name: "Open GuruDrona · OpenCode",
    run: () => ctx.app.openView("opencode"),
  });
  const unregisterPlacement = ctx.placeAction({ id: "sidebar-opencode", actionId: "open-opencode", location: "sidebar" });

  return () => {
    disposed = true;
    unregisterPlacement();
    unregisterAction();
    unregisterView();
    registration?.dispose();
  };
}
