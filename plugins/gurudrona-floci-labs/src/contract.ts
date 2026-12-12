import { CLOUDS, CLOUD_IDS, type CloudId } from "./labs.ts";

/** GuruDrona Floci labs — settings + progress (browser-safe, no Node built-ins). */

export interface Settings {
  awsEndpoint: string;
  azureEndpoint: string;
  gcpEndpoint: string;
  /** Folder that may contain a native `floci-aws` binary (AWS only; see scripts/floci.*). */
  nativeBinDir: string;
}

export const DEFAULT_SETTINGS: Settings = {
  awsEndpoint: CLOUDS.aws.defaultEndpoint,
  azureEndpoint: CLOUDS.azure.defaultEndpoint,
  gcpEndpoint: CLOUDS.gcp.defaultEndpoint,
  nativeBinDir: "",
};

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function cleanEndpoint(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const trimmed = value.trim().replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? trimmed : fallback;
  } catch { return fallback; }
}

export function parseSettings(value: unknown): Settings {
  const r = record(value) ?? {};
  return {
    awsEndpoint: cleanEndpoint(r.awsEndpoint, DEFAULT_SETTINGS.awsEndpoint),
    azureEndpoint: cleanEndpoint(r.azureEndpoint, DEFAULT_SETTINGS.azureEndpoint),
    gcpEndpoint: cleanEndpoint(r.gcpEndpoint, DEFAULT_SETTINGS.gcpEndpoint),
    nativeBinDir: typeof r.nativeBinDir === "string" ? r.nativeBinDir.trim() : "",
  };
}

export function parseSettingChange(value: unknown): { key: keyof Settings; value: string } {
  const r = record(value);
  if (!r || typeof r.key !== "string" || typeof r.value !== "string") {
    throw new Error("Expected {key, value} setting change");
  }
  const key = r.key as keyof Settings;
  if (!(key in DEFAULT_SETTINGS)) throw new Error(`Unknown setting: ${r.key}`);
  return { key, value: parseSettings({ ...DEFAULT_SETTINGS, [key]: r.value })[key] };
}

export function endpointFor(settings: Settings, cloud: CloudId): string {
  return cloud === "aws" ? settings.awsEndpoint : cloud === "azure" ? settings.azureEndpoint : settings.gcpEndpoint;
}

/** The Azurite-compatible connection string for the configured Azure endpoint. */
export function azureConnectionString(settings: Settings): string {
  const base = settings.azureEndpoint.replace(/\/+$/, "");
  return (
    `DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;` +
    `AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;` +
    `BlobEndpoint=${base}/devstoreaccount1;QueueEndpoint=${base}/devstoreaccount1-queue;TableEndpoint=${base}/devstoreaccount1-table;`
  );
}

/** Substitute {endpoint} / {azureConnectionString} tokens in an argv/env value. */
export function substituteTokens(value: string, settings: Settings, cloud: CloudId): string {
  return value
    .replaceAll("{azureConnectionString}", azureConnectionString(settings))
    .replaceAll("{endpoint}", endpointFor(settings, cloud));
}

/* ---------------- progress ---------------- */

export type StepStatus = "passed" | "manual";
export interface StepProgress { status: StepStatus; at: string; detail?: string }
export interface ProgressState {
  version: 1;
  labs: Record<string, Record<string, StepProgress>>;
}

export function emptyProgress(): ProgressState {
  return { version: 1, labs: {} };
}

export function parseProgress(value: unknown): ProgressState {
  const state = emptyProgress();
  const r = record(value);
  if (!r || r.version !== 1) return state;
  const labs = record(r.labs);
  if (!labs) return state;
  for (const [labId, stepsRaw] of Object.entries(labs)) {
    const steps = record(stepsRaw);
    if (!steps) continue;
    for (const [stepId, stepRaw] of Object.entries(steps)) {
      const s = record(stepRaw);
      if (!s || (s.status !== "passed" && s.status !== "manual")) continue;
      state.labs[labId] ??= {};
      state.labs[labId]![stepId] = {
        status: s.status,
        at: typeof s.at === "string" ? s.at : new Date(0).toISOString(),
        ...(typeof s.detail === "string" ? { detail: s.detail.slice(0, 500) } : {}),
      };
    }
  }
  return state;
}

export function isCloudId(value: string): value is CloudId {
  return (CLOUD_IDS as string[]).includes(value);
}
