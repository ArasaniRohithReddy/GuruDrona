import { LIMITS, resolveCompiler, type Settings } from "./contract.ts";

/**
 * OnlineCompiler.io code runner (https://onlinecompiler.io/docs).
 *
 *  - Guest (default when no key): POST {base}/api/guest/run-code/ — no auth,
 *    20 runs/hour/address, 5s per run. Zero configuration.
 *  - API key (user's free key, 100,000 runs/month, no card):
 *    POST {base}/api/run-code-sync/ with `Authorization: <key>`.
 *    Get a key at https://api.onlinecompiler.io/compilers/api-keys/
 *    Store it in this plugin's credentials.json as {"apiKey": "…"} —
 *    never in settings.json.
 *
 * Code and stdin leave this machine and run in OnlineCompiler's sandbox
 * (no network there). Pure language practice only — code that must reach
 * localhost (e.g. Floci SDK labs) cannot run online; use the local tools.
 */

export type FetchFn = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface RunResult {
  provider: "guest" | "api";
  compiler: string;
  output: string;
  error: string;
  status: string;
  exitCode: number | null;
  timeSec?: string;
  truncated: boolean;
  guestRunsLeft?: number;
}

export interface RunRequest { language: string; code: string; input?: string }

function tail(text: string, max = 800): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

interface ApiResponse {
  output?: string;
  error?: string;
  status?: string;
  exit_code?: number | null;
  time?: string;
  truncated?: boolean;
  guest?: { runs_left_this_hour?: number };
  detail?: string;
}

export async function runOnline(
  request: RunRequest,
  opts: { settings: Settings; apiKey?: string; fetchFn?: FetchFn; signal?: AbortSignal },
): Promise<RunResult> {
  const { settings, apiKey } = opts;
  const fetchFn = opts.fetchFn ?? fetch;
  const { compiler } = resolveCompiler(request.language);
  const base = settings.apiBaseUrl.replace(/\/+$/, "");

  let provider: "guest" | "api";
  if (settings.provider === "off") {
    throw new Error("Online coding is turned off in plugin settings (provider=off). The local coding-questions plugin still runs code on this machine.");
  } else if (settings.provider === "guest") {
    provider = "guest";
  } else if (settings.provider === "api") {
    if (!apiKey) throw new Error("Provider is set to api but no API key is configured. Get a free key at https://api.onlinecompiler.io/compilers/api-keys/ and put {\"apiKey\": \"…\"} in this plugin's credentials.json data file — or switch the provider to auto/guest.");
    provider = "api";
  } else {
    provider = apiKey ? "api" : "guest";
  }

  const path = provider === "api" ? "/api/run-code-sync/" : "/api/guest/run-code/";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider === "api" && apiKey) headers.Authorization = apiKey;

  const bodyPayload: Record<string, unknown> = { compiler, code: request.code };
  if (request.input) bodyPayload.input = request.input;

  let response: Response;
  try {
    response = await fetchFn(`${base}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(bodyPayload),
      signal: opts.signal,
    });
  } catch (error) {
    throw new Error(`OnlineCompiler.io unreachable (${base}): ${error instanceof Error ? error.message : String(error)}`);
  }

  const rawText = await response.text().catch(() => "");
  let payload: ApiResponse = {};
  try { payload = JSON.parse(rawText) as ApiResponse; } catch { /* handled below */ }

  if (!response.ok) {
    const detail = payload.detail ? tail(payload.detail) : tail(rawText.trim(), 300);
    if (response.status === 401 || response.status === 403) {
      throw new Error(`OnlineCompiler.io rejected the API key (HTTP ${response.status}). Check credentials.json holds a valid free key from https://api.onlinecompiler.io/compilers/api-keys/ — or switch provider to guest. ${detail}`);
    }
    if (response.status === 429) {
      throw new Error(`OnlineCompiler.io rate limit (HTTP 429)${provider === "guest" ? " — guest runs are 20/hour per address. Get a free API key (100,000 runs/month) at https://api.onlinecompiler.io/compilers/api-keys/ and add it to this plugin's credentials.json" : ""}. ${detail}`);
    }
    throw new Error(`OnlineCompiler.io run failed (HTTP ${response.status}): ${detail || "no detail"}`);
  }

  const output = (payload.output ?? "").slice(0, LIMITS.maxOutputChars);
  const error = (payload.error ?? "").slice(0, LIMITS.maxOutputChars);
  return {
    provider,
    compiler,
    output,
    error,
    status: payload.status ?? "unknown",
    exitCode: typeof payload.exit_code === "number" ? payload.exit_code : null,
    timeSec: payload.time,
    truncated: payload.truncated === true || (payload.output?.length ?? 0) > LIMITS.maxOutputChars,
    guestRunsLeft: payload.guest?.runs_left_this_hour,
  };
}
