/** GuruDrona · OpenCode bridge — shared settings and pure guards.
 *  This module is imported by the browser frontend, so it must stay free of
 *  Node built-ins. Node-only path resolution lives in workspace.ts. */

export interface Settings {
  serverUrl: string;
  transport: "cli" | "server";
  opencodeBin: string;
  workspaceRoot: string;
  allowRunCommand: boolean;
  askTimeoutMs: number;
}

export const DEFAULT_SETTINGS: Settings = {
  serverUrl: "http://127.0.0.1:4096",
  transport: "cli",
  opencodeBin: "opencode",
  workspaceRoot: "",
  allowRunCommand: false,
  askTimeoutMs: 240_000,
};

export const LIMITS = {
  maxReadBytes: 512 * 1024,
  maxWriteBytes: 512 * 1024,
  maxFetchBytes: 2 * 1024 * 1024,
  maxFetchChars: 50_000,
  maxCommandOutputChars: 50_000,
  maxPromptChars: 20_000,
  defaultCommandTimeoutMs: 120_000,
  maxCommandTimeoutMs: 600_000,
  minCommandTimeoutMs: 1_000,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS };
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (typeof value.serverUrl === "string" && value.serverUrl.trim()) {
    const url = value.serverUrl.trim().replace(/\/+$/, "");
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") out.serverUrl = url;
    } catch { /* keep default */ }
  }
  if (value.transport === "cli" || value.transport === "server") out.transport = value.transport;
  if (typeof value.opencodeBin === "string" && value.opencodeBin.trim()) out.opencodeBin = value.opencodeBin.trim();
  if (typeof value.workspaceRoot === "string") out.workspaceRoot = value.workspaceRoot.trim();
  if (typeof value.allowRunCommand === "boolean") out.allowRunCommand = value.allowRunCommand;
  if (typeof value.askTimeoutMs === "number" && Number.isFinite(value.askTimeoutMs)) {
    out.askTimeoutMs = Math.min(600_000, Math.max(5_000, Math.round(value.askTimeoutMs)));
  }
  return out;
}

export function parseSettingChange(value: unknown): { key: keyof Settings; value: Settings[keyof Settings] } {
  if (!isRecord(value) || typeof value.key !== "string" || !("value" in value)) {
    throw new Error("Expected {key, value} setting change");
  }
  const merged = parseSettings({ ...DEFAULT_SETTINGS, [value.key]: value.value });
  const key = value.key as keyof Settings;
  if (!(key in DEFAULT_SETTINGS)) throw new Error(`Unknown setting: ${value.key}`);
  return { key, value: merged[key] };
}

/** Plugin credential files are never readable/writable through teaching tools. Pure string logic (browser-safe). */
export function isCredentialPath(filePath: string): boolean {
  const base = filePath.split(/[\\/]/).pop()?.toLowerCase() ?? "";
  return (
    base === "credentials.json" ||
    base.startsWith(".credentials.json-") ||
    base === "auth.json" ||
    base.endsWith("-credentials.json")
  );
}

export function clampTimeout(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(LIMITS.maxCommandTimeoutMs, Math.max(LIMITS.minCommandTimeoutMs, Math.round(value)));
}

export function requireString(value: unknown, field: string, maxChars: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Expected a non-empty ${field}`);
  if (value.length > maxChars) throw new Error(`${field} is too long (max ${maxChars} characters)`);
  return value;
}

export function optionalString(value: unknown, field: string, maxChars: number): string | undefined {
  if (value === undefined) return undefined;
  return requireString(value, field, maxChars);
}
