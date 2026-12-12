import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "learnharness-plugin-api";
import { DEFAULT_SETTINGS, parseProgress, parseSettings, type ProgressState, type Settings } from "./contract.ts";
import { CLOUDS, CLOUD_IDS, type CloudId, type Lab } from "./labs.ts";

interface EndpointInfo { reachable: boolean; detail: string }
interface Environment {
  docker: { available: boolean; version: string };
  podman: { available: boolean; version: string };
  flociCli: { available: boolean; version: string };
  nativeAws: { available: boolean; via: string };
  endpoints: Record<string, EndpointInfo>;
  modes: Record<string, string>;
}
interface LabState {
  labs: Lab[];
  progress: ProgressState;
  settings: Settings;
  environment: Environment;
}

export function activate(ctx: PluginFrontendContext): () => void {
  let disposed = false;
  let current: Settings = { ...DEFAULT_SETTINGS };
  let registration: PluginWidgetHandle<PluginSettingsSchema> | undefined;

  const rows = (settings: Settings): PluginSettingsSchema["rows"] => [
    {
      key: "awsEndpoint", type: "text", label: "AWS Floci endpoint",
      description: "Default http://localhost:4566. Point at any running Floci (Docker, native binary, remote/CI).",
      value: settings.awsEndpoint,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "awsEndpoint", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "azureEndpoint", type: "text", label: "Azure Floci endpoint",
      value: settings.azureEndpoint,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "azureEndpoint", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "gcpEndpoint", type: "text", label: "GCP Floci endpoint",
      value: settings.gcpEndpoint,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "gcpEndpoint", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
    {
      key: "nativeBinDir", type: "text", label: "Native floci-aws folder (AWS without Docker)",
      description: "Folder containing floci-aws[.exe] from scripts/floci.ps1|sh native. Leave blank to use PATH/docker.",
      value: settings.nativeBinDir,
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "nativeBinDir", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
  ];

  registration = ctx.registerSettings({ rows: rows(current) });
  void ctx.call<Settings>("get-settings").then((loaded) => {
    if (disposed || ctx.signal.aborted) return;
    current = parseSettings(loaded);
    registration?.update({ rows: rows(current) });
  }).catch(() => { /* defaults stand */ });

  const unregisterView = ctx.registerView({
    id: "labs",
    name: "GuruDrona · Floci labs",
    mount(container, signal) {
      let widgets: Array<{ dispose(): void }> = [];
      const el = (tag: string, text?: string, style?: string) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (style) node.style.cssText = style;
        return node;
      };
      const sectionStyle = "border:1px solid var(--border);border-radius:8px;padding:12px;margin:12px 0;";
      const codeStyle = "white-space:pre-wrap;background:var(--background);border:1px solid var(--border);border-radius:6px;padding:8px;font-size:12px;overflow-x:auto;";

      const clearWidgets = () => {
        widgets.forEach((w) => { try { w.dispose(); } catch { /* gone */ } });
        widgets = [];
      };

      const render = (state: LabState) => {
        clearWidgets();
        container.replaceChildren();
        const env = state.environment;

        container.append(el("h2", "GuruDrona · Floci cloud labs"));
        container.append(el("p", "Hands-on AWS, Azure and GCP — locally, with Floci (free, MIT). No cloud account, no subscription, no surprise bill. Start an emulator (Docker Compose, the AWS native binary, or point Settings at any running endpoint), run each step's commands, then Check step: GuruDrona verifies against the emulator instead of trusting you. No emulator? Use the predict prompts and mark steps practised — honestly labelled manual."));

        container.append(el("h3", "Your environment"));
        const envCard = el("div", undefined, sectionStyle);
        const lines = CLOUD_IDS.map((cloud: CloudId) => {
          const info = CLOUDS[cloud];
          const probe = env.endpoints[cloud];
          const up = probe?.reachable ? "● reachable" : "○ not reachable";
          return `${info.label} (${info.defaultEndpoint}, image ${info.dockerImage}): ${up}\n  mode: ${env.modes[cloud] ?? "?"} · ${probe?.detail ?? ""}\n  console: ${info.defaultEndpoint}${info.consolePath}\n  native: ${info.nativeNote}`;
        });
        lines.push("");
        lines.push(`Docker: ${env.docker.available ? env.docker.version || "available" : "not found"} · Podman: ${env.podman.available ? "available" : "not found"} · floci CLI: ${env.flociCli.available ? "available" : "not found"} · native floci-aws: ${env.nativeAws.available ? `available (${env.nativeAws.via})` : "not found"}`);
        envCard.append(el("pre", lines.join("\n"), "white-space:pre-wrap;font-size:12px;margin:0;"));
        container.append(envCard);

        const refreshHost = el("div");
        container.append(refreshHost);
        widgets.push(ctx.ui.mountButton(refreshHost, {
          label: "Refresh environment",
          onClick: async () => { render(await ctx.call<LabState>("get-state")); },
        }, { signal }));

        for (const lab of state.labs) {
          const doneCount = Object.keys(state.progress.labs[lab.id] ?? {}).length;
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", `${lab.title}  —  ${doneCount}/${lab.steps.length}`));
          card.append(el("p", `${lab.goal} (~${lab.estMinutes} min · ${CLOUDS[lab.cloud].label})`));

          for (const step of lab.steps) {
            const stepProgress = state.progress.labs[lab.id]?.[step.id];
            const stepBox = el("div", undefined, "border-top:1px solid var(--border);padding:10px 0;");
            const titleRow = el("div");
            titleRow.append(el("strong", `${step.title} `));
            if (stepProgress) {
              const badgeHost = el("span");
              titleRow.append(badgeHost);
              widgets.push(ctx.ui.mountBadge(badgeHost, {
                text: stepProgress.status === "passed" ? "checked ✓" : "practised (manual)",
                color: stepProgress.status === "passed" ? "#1a7f37" : "#9a6700",
              }, { signal }));
            }
            stepBox.append(titleRow);

            const explainHost = el("div");
            stepBox.append(explainHost);
            widgets.push(ctx.ui.mountMarkdown(explainHost, { text: step.explain }, { signal }));

            stepBox.append(el("pre", step.commands.join("\n"), codeStyle));

            if (step.predict) {
              const predict = el("div", undefined, "margin:8px 0;");
              predict.append(el("p", `Predict (no-emulator mode): ${step.predict.question}`));
              predict.append(el("p", `Hint: ${step.predict.hint}`));
              stepBox.append(predict);
            }

            const result = el("pre", stepProgress?.detail ?? "", "white-space:pre-wrap;font-size:12px;margin:8px 0;");
            stepBox.append(result);

            const actions = el("div", undefined, "display:flex;gap:8px;flex-wrap:wrap;");
            stepBox.append(actions);
            widgets.push(ctx.ui.mountButton(actions, {
              label: "Check step",
              async onClick() {
                result.textContent = "Checking…";
                try {
                  const checked = await ctx.call<{ outcome: { status: string; detail: string }; progress: ProgressState }>(
                    "check-step", { labId: lab.id, stepId: step.id },
                  );
                  result.textContent = `${checked.outcome.status.toUpperCase()}\n${checked.outcome.detail}`;
                  if (checked.outcome.status === "passed" || checked.outcome.status === "manual") {
                    render({ ...state, progress: parseProgress(checked.progress) });
                  }
                } catch (error) {
                  result.textContent = `Check failed: ${error instanceof Error ? error.message : String(error)}`;
                }
              },
            }, { signal }));
            widgets.push(ctx.ui.mountButton(actions, {
              label: "Mark practised (manual)",
              async onClick() {
                const marked = await ctx.call<{ progress: ProgressState }>("mark-step", { labId: lab.id, stepId: step.id });
                render({ ...state, progress: parseProgress(marked.progress) });
              },
            }, { signal }));
            card.append(stepBox);
          }

          const labActions = el("div", undefined, "margin-top:8px;");
          card.append(labActions);
          widgets.push(ctx.ui.mountButton(labActions, {
            label: "Reset this lab",
            async onClick() {
              const reset = await ctx.call<{ progress: ProgressState }>("reset-lab", { labId: lab.id });
              render({ ...state, progress: parseProgress(reset.progress) });
            },
          }, { signal }));

          container.append(card);
        }
      };

      container.append(el("p", "Checking…"));
      void ctx.call<LabState>("get-state").then((state) => {
        if (!signal.aborted) render(state);
      }).catch((error: unknown) => {
        if (!signal.aborted) container.replaceChildren(el("p", `Could not load labs: ${error instanceof Error ? error.message : String(error)}`));
      });

      return () => {
        clearWidgets();
        container.replaceChildren();
      };
    },
  });

  const unregisterAction = ctx.registerAction({
    id: "open-labs",
    name: "Open GuruDrona · Floci labs",
    run: () => ctx.app.openView("labs"),
  });
  const unregisterPlacement = ctx.placeAction({ id: "sidebar-labs", actionId: "open-labs", location: "sidebar" });

  return () => {
    disposed = true;
    unregisterPlacement();
    unregisterAction();
    unregisterView();
    registration?.dispose();
  };
}
