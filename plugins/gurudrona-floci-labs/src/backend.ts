import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import type { PluginBackendContext } from "learnharness-plugin-api";
import {
  azureConnectionString, emptyProgress, endpointFor, parseProgress, parseSettingChange,
  parseSettings, substituteTokens, type ProgressState, type Settings,
} from "./contract.ts";
import { CLOUDS, CLOUD_IDS, LABS, findLab, findStep, type CloudId, type Lab, type LabStep } from "./labs.ts";

const CHECK_TIMEOUT_MS = 30_000;
const OUTPUT_CAP = 20_000;

const INSTRUCTIONS = `GuruDrona Floci labs: free, local AWS (:4566) / Azure (:4577) / GCP (:4588) emulators — no cloud account, no bill.
- Labs (gurudrona-floci-labs view) teach S3/SQS/DynamoDB, Blob/Queue/Resource Groups, and GCS/Pub/Sub/Secret Manager against Floci. Use gurudrona_floci_status to see which endpoints/CLIs/Docker are actually available, and gurudrona_floci_check to verify a lab step instead of trusting claims.
- Emulator run modes, per cloud: Docker/Podman Compose (docker-compose.floci.yml), native binary (AWS only: floci-aws_* via scripts/floci.ps1|sh native; Azure/GCP publish images only), or endpoint-only (settings point at any running Floci). If nothing is reachable, teach with the labs' predict prompts and honest manual marking — never fabricate a passing check.
- Cloud CLIs (aws/az/gcloud) may be missing on the learner's machine; a check then reports cli-missing with install hints. Endpoint env vars are injected by the check runner (AWS_ENDPOINT_URL, AZURE_STORAGE_CONNECTION_STRING, *_EMULATOR_HOST).
- Always end lab work with the cleanup step. Never run lab commands against real cloud endpoints: verify the endpoint is localhost/a configured Floci first (gurudrona_floci_status).`;

function textResult(text: string, details: Record<string, unknown> = {}) {
  return { content: [{ type: "text" as const, text }], details };
}

function recordOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected input object");
  return value as Record<string, unknown>;
}

function tail(text: string, max = 2_000): string {
  return text.length > max ? `…${text.slice(-max)}` : text;
}

interface RunOutput { code: number | null; stdout: string; stderr: string; missing?: boolean }

/** Windows bare-name resolution (npm/pip .cmd shims cannot spawn directly):
 *  native .exe first, then the Node entry referenced by a shim, then cmd.exe /c. */
function resolveWin32(bin: string, args: string[], env: NodeJS.ProcessEnv): { file: string; args: string[] } | null {
  if (process.platform !== "win32" || /[\\/]/.test(bin) || /\.[a-z0-9]+$/i.test(bin)) return null;
  const dirs = (env.PATH ?? "").split(";").filter(Boolean);
  const exists = (p: string) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
  for (const dir of dirs) {
    const exe = path.join(dir, `${bin}.exe`);
    if (exists(exe)) return { file: exe, args };
  }
  for (const dir of dirs) {
    for (const name of [`${bin}.cmd`, bin, `${bin}.ps1`]) {
      const shim = path.join(dir, name);
      if (!exists(shim)) continue;
      let text = "";
      try { text = fs.readFileSync(shim, "utf8").slice(0, 16_384); } catch { continue; }
      const match = /node_modules[\\/][^\s"'`]+/.exec(text);
      if (match) {
        const candidate = path.join(dir, match[0].replace(/\//g, "\\")).replace(/["';]+$/, "");
        if (!exists(candidate)) continue;
        const ext = path.extname(candidate).toLowerCase();
        if (ext === ".exe" || ext === ".com") return { file: candidate, args };
        return { file: process.execPath, args: [candidate, ...args] };
      }
    }
  }
  for (const dir of dirs) {
    const cmdShim = path.join(dir, `${bin}.cmd`);
    if (exists(cmdShim)) return { file: env.ComSpec || "cmd.exe", args: ["/c", cmdShim, ...args] };
  }
  return null;
}

function runArgv(argv: string[], env: NodeJS.ProcessEnv, timeoutMs = CHECK_TIMEOUT_MS, signal?: AbortSignal): Promise<RunOutput> {
  return new Promise((resolve) => {
    const [bin, ...args] = argv;
    if (!bin) { resolve({ code: null, stdout: "", stderr: "empty argv", missing: true }); return; }
    const resolvedWin = resolveWin32(bin, args, env);
    const child = spawn(resolvedWin?.file ?? bin, resolvedWin?.args ?? args, { env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const kill = () => { try { child.kill(); } catch { /* gone */ } };
    const timer = setTimeout(kill, timeoutMs);
    const onAbort = () => kill();
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", (c: Buffer) => { stdout = (stdout + c.toString("utf8")).slice(-OUTPUT_CAP); });
    child.stderr?.on("data", (c: Buffer) => { stderr = (stderr + c.toString("utf8")).slice(-OUTPUT_CAP); });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code: null, stdout, stderr: stderr || error.message, missing: (error as NodeJS.ErrnoException).code === "ENOENT" });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code, stdout, stderr });
    });
  });
}

function expandHome(value: string): string {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) return path.join(os.homedir(), value.slice(2));
  return value;
}

export interface EndpointProbe { cloud: CloudId; endpoint: string; reachable: boolean; detail: string }

async function probeEndpoint(cloud: CloudId, endpoint: string, signal?: AbortSignal): Promise<EndpointProbe> {
  const base = endpoint.replace(/\/+$/, "");
  const paths = ["/_floci/health", "/health", "/_floci/info"];
  for (const p of paths) {
    try {
      const response = await fetch(`${base}${p}`, { signal, redirect: "follow" });
      const body = await response.text().catch(() => "");
      const isJson = /json/i.test(response.headers.get("content-type") ?? "");
      if (response.ok && (isJson || p === "/health")) {
        return { cloud, endpoint, reachable: true, detail: `${p} -> ${response.status} ${tail(body.trim(), 160)}` };
      }
      if (response.status < 500 && p === "/_floci/info") {
        return { cloud, endpoint, reachable: true, detail: `${p} -> ${response.status} (something answers here)` };
      }
    } catch { /* try next */ }
  }
  // Last resort: any HTTP answer on / means an emulator (or something) is listening.
  try {
    const response = await fetch(`${base}/`, { signal, redirect: "manual" });
    return { cloud, endpoint, reachable: response.status < 500, detail: `/ -> ${response.status}` };
  } catch (error) {
    return { cloud, endpoint, reachable: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

function cloudEnv(cloud: CloudId, settings: Settings): Record<string, string> {
  const endpoint = endpointFor(settings, cloud);
  if (cloud === "aws") {
    return {
      AWS_ENDPOINT_URL: endpoint,
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
      AWS_DEFAULT_REGION: "us-east-1",
    };
  }
  if (cloud === "azure") {
    return { AZURE_STORAGE_CONNECTION_STRING: azureConnectionString(settings) };
  }
  const hostPort = (() => { try { return new URL(endpoint).host; } catch { return "localhost:4588"; } })();
  return {
    STORAGE_EMULATOR_HOST: endpoint,
    PUBSUB_EMULATOR_HOST: hostPort,
    FIRESTORE_EMULATOR_HOST: hostPort,
    SECRET_MANAGER_EMULATOR_HOST: hostPort,
    GOOGLE_CLOUD_PROJECT: "floci-local",
  };
}

export type CheckOutcome = {
  labId: string;
  stepId: string;
  status: "passed" | "failed" | "cli-missing" | "endpoint-down" | "manual";
  detail: string;
};

export function activate(ctx: PluginBackendContext): () => void {
  const settingsFile = path.join(ctx.dataDirectory, "settings.json");
  const progressFile = path.join(ctx.dataDirectory, "progress.json");
  let settings: Settings;
  try { settings = parseSettings(JSON.parse(fs.readFileSync(settingsFile, "utf8"))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    settings = parseSettings(null);
  }
  let progress: ProgressState;
  try { progress = parseProgress(JSON.parse(fs.readFileSync(progressFile, "utf8"))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    progress = emptyProgress();
  }

  const assertActive = () => { if (ctx.signal.aborted) throw new Error("GuruDrona Floci labs is disabled."); };

  const save = (file: string, value: unknown) => {
    fs.mkdirSync(ctx.dataDirectory, { recursive: true });
    const temporary = path.join(ctx.dataDirectory, `.state-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
  };

  const saveProgress = () => save(progressFile, progress);

  const recordStep = (labId: string, stepId: string, status: "passed" | "manual", detail: string) => {
    progress.labs[labId] ??= {};
    progress.labs[labId]![stepId] = { status, at: new Date().toISOString(), detail: detail.slice(0, 500) };
    saveProgress();
  };

  const environment = async () => {
    const [docker, podman, flociCli] = await Promise.all([
      runArgv(["docker", "--version"], process.env, 8_000),
      runArgv(["podman", "--version"], process.env, 8_000),
      runArgv(["floci", "--version"], process.env, 8_000),
    ]);
    const nativeName = process.platform === "win32" ? "floci-aws.exe" : "floci-aws";
    const hasNativeIn = (dir: string): boolean => {
      try {
        return fs.readdirSync(dir).some((f) => f === nativeName || /^floci-aws-(windows|linux|darwin)-/.test(f));
      } catch { return false; }
    };
    const nativeInDir = settings.nativeBinDir.trim()
      ? hasNativeIn(expandHome(settings.nativeBinDir.trim()))
      : hasNativeIn(path.join(process.cwd(), ".floci-bin"));
    const nativeOnPath = !nativeInDir && (await runArgv(["floci-aws", "--version"], process.env, 8_000)).code !== null;
    const probes = await Promise.all(CLOUD_IDS.map((cloud) => probeEndpoint(cloud, endpointFor(settings, cloud), ctx.signal)));
    const endpoints = Object.fromEntries(probes.map((p) => [p.cloud, p]));
    return {
      docker: { available: docker.code === 0, version: tail((docker.stdout || docker.stderr).trim(), 160) },
      podman: { available: podman.code === 0, version: tail((podman.stdout || podman.stderr).trim(), 160) },
      flociCli: { available: flociCli.code === 0, version: tail((flociCli.stdout || flociCli.stderr).trim(), 160) },
      nativeAws: { available: nativeInDir || nativeOnPath, via: nativeInDir ? (settings.nativeBinDir.trim() ? `nativeBinDir (${nativeName})` : ".floci-bin (repo root)") : nativeOnPath ? "PATH (floci-aws)" : "" },
      endpoints,
      settings: { ...settings },
      clouds: CLOUDS,
      modes: {
        aws: endpoints.aws?.reachable ? "endpoint reachable" : docker.code === 0 || podman.code === 0 ? "docker compose" : (nativeInDir || nativeOnPath) ? "native binary" : "endpoint-only (start Floci somehow, or use predict/manual mode)",
        azure: endpoints.azure?.reachable ? "endpoint reachable" : docker.code === 0 || podman.code === 0 ? "docker compose" : "endpoint-only (no native binary upstream yet)",
        gcp: endpoints.gcp?.reachable ? "endpoint reachable" : docker.code === 0 || podman.code === 0 ? "docker compose" : "endpoint-only (no native binary upstream yet)",
      },
    };
  };

  const checkStep = async (lab: Lab, step: LabStep): Promise<CheckOutcome> => {
    const base = { labId: lab.id, stepId: step.id };
    if (step.check.kind === "manual") {
      return { ...base, status: "manual", detail: step.check.note ?? "This step is verified manually (see the step instructions)." };
    }
    if (step.check.kind === "endpoint") {
      const probe = await probeEndpoint(lab.cloud, endpointFor(settings, lab.cloud), ctx.signal);
      if (probe.reachable) {
        recordStep(lab.id, step.id, "passed", probe.detail);
        return { ...base, status: "passed", detail: probe.detail };
      }
      return { ...base, status: "endpoint-down", detail: `Floci ${CLOUDS[lab.cloud].label} not reachable at ${probe.endpoint} (${probe.detail}). Start it (Docker/native/endpoint modes — see docs/gurudrona.md), or use the predict prompt / mark practised manually.` };
    }
    const argv = (step.check.argv ?? []).map((a) => substituteTokens(a, settings, lab.cloud));
    if (argv.length === 0) return { ...base, status: "manual", detail: step.check.note ?? "No automated check for this step." };
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...cloudEnv(lab.cloud, settings),
      ...Object.fromEntries(Object.entries(step.check.env ?? {}).map(([k, v]) => [k, expandHome(substituteTokens(v, settings, lab.cloud))])),
    };
    const probe = await probeEndpoint(lab.cloud, endpointFor(settings, lab.cloud), ctx.signal);
    const run = await runArgv(argv, env, CHECK_TIMEOUT_MS, ctx.signal);
    if (run.missing) {
      const bin = argv[0];
      const winHint = process.platform === "win32" && bin
        ? " On Windows, prefer the native installer (e.g. AWS CLI v2 ships aws.exe): pip's aws.cmd shim cannot be launched directly by the checker."
        : "";
      return {
        ...base, status: "cli-missing",
        detail: `\`${bin}\` was not found on PATH${probe.reachable ? " (the emulator itself IS reachable)" : " (and the emulator endpoint is not reachable either)"}. Install the ${lab.cloud === "aws" ? "AWS CLI" : lab.cloud === "azure" ? "Azure CLI" : "gcloud CLI"}, or mark the step practised manually after running it elsewhere.${winHint}`,
      };
    }
    const output = `${run.stdout}\n${run.stderr}`;
    if (run.code !== 0) {
      return { ...base, status: "failed", detail: `\`${argv.join(" ")}\` exited ${run.code}.\n${tail(output.trim(), 1_500)}` };
    }
    if (step.check.expectIncludes && !output.includes(step.check.expectIncludes)) {
      return { ...base, status: "failed", detail: `Command succeeded but output does not contain "${step.check.expectIncludes}" yet. Run the step commands first.\n${tail(output.trim(), 1_500)}` };
    }
    if (step.check.expectExcludes && output.includes(step.check.expectExcludes)) {
      return { ...base, status: "failed", detail: `Output still contains "${step.check.expectExcludes}" — cleanup has not happened yet.\n${tail(output.trim(), 1_500)}` };
    }
    recordStep(lab.id, step.id, "passed", tail(output.trim(), 300));
    return { ...base, status: "passed", detail: tail(output.trim(), 1_500) || "check passed" };
  };

  const disposers: Array<() => void> = [];
  disposers.push(ctx.registerInstructions({ agents: ["prober", "teacher", "practice"], text: INSTRUCTIONS }));
  disposers.push(ctx.registerTools({
    agents: ["prober", "teacher", "practice"],
    create: () => [
      {
        name: "gurudrona_floci_status",
        description: "Report Floci lab environment: per-cloud endpoint reachability (AWS :4566, Azure :4577, GCP :4588), Docker/Podman/floci-cli/native-binary availability, run mode per cloud, and lab progress. Check before claiming a lab can run.",
        parameters: Type.Object({}),
        execute: async () => {
          assertActive();
          const env = await environment();
          const done = LABS.map((lab) => `${lab.id}: ${Object.keys(progress.labs[lab.id] ?? {}).length}/${lab.steps.length} steps`).join(", ");
          return textResult(`Floci labs environment:\n${JSON.stringify(env, null, 2)}\nProgress: ${done}`, { environment: env });
        },
      },
      {
        name: "gurudrona_floci_check",
        description: "Verify one Floci lab step by running its checker (endpoint probe or allow-listed cloud CLI command). Returns passed/failed/cli-missing/endpoint-down/manual with detail. Passing steps are recorded in lab progress.",
        parameters: Type.Object({
          labId: Type.String({ description: "e.g. aws-s3, azure-blob, gcp-pubsub" }),
          stepId: Type.String({ description: "Step id inside the lab, e.g. create, upload, cleanup" }),
        }),
        execute: async (_id: string, args: unknown) => {
          assertActive();
          const a = recordOf(args);
          const labId = typeof a.labId === "string" ? a.labId : "";
          const stepId = typeof a.stepId === "string" ? a.stepId : "";
          const lab = findLab(labId);
          const step = lab ? findStep(labId, stepId) : undefined;
          if (!lab || !step) throw new Error(`Unknown lab/step: ${labId}/${stepId}. Labs: ${LABS.map((l) => `${l.id}(${l.steps.map((s) => s.id).join("|")})`).join(", ")}`);
          const outcome = await checkStep(lab, step);
          return textResult(`${lab.title} · ${step.title}: ${outcome.status}\n${outcome.detail}`, { ...outcome });
        },
      },
    ] as never,
  }));

  const handle = (name: string, fn: (input: unknown) => unknown) => { disposers.push(ctx.handle(name, fn)); };

  handle("get-settings", () => { assertActive(); return { ...settings }; });
  handle("set-setting", (input) => {
    assertActive();
    const { key, value } = parseSettingChange(input);
    settings = parseSettings({ ...settings, [key]: value });
    save(settingsFile, settings);
    return { ...settings };
  });
  handle("get-state", async () => {
    assertActive();
    const env = await environment();
    return { labs: LABS, clouds: CLOUDS, progress, settings, environment: env };
  });
  handle("check-step", async (input) => {
    assertActive();
    const a = recordOf(input);
    const labId = typeof a.labId === "string" ? a.labId : "";
    const stepId = typeof a.stepId === "string" ? a.stepId : "";
    const lab = findLab(labId);
    const step = lab ? findStep(labId, stepId) : undefined;
    if (!lab || !step) throw new Error(`Unknown lab/step: ${labId}/${stepId}`);
    const outcome = await checkStep(lab, step);
    return { outcome, progress };
  });
  handle("mark-step", (input) => {
    assertActive();
    const a = recordOf(input);
    const labId = typeof a.labId === "string" ? a.labId : "";
    const stepId = typeof a.stepId === "string" ? a.stepId : "";
    if (!findStep(labId, stepId)) throw new Error(`Unknown lab/step: ${labId}/${stepId}`);
    recordStep(labId, stepId, "manual", "Marked practised by the learner (no emulator verification).");
    return { progress };
  });
  handle("reset-lab", (input) => {
    assertActive();
    const a = recordOf(input);
    const labId = typeof a.labId === "string" ? a.labId : "";
    if (!findLab(labId)) throw new Error(`Unknown lab: ${labId}`);
    delete progress.labs[labId];
    saveProgress();
    return { progress };
  });

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    disposers.splice(0).forEach((dispose) => { try { dispose(); } catch { /* already gone */ } });
  };
}
