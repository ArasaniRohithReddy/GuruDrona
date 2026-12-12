import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { LIMITS, type Settings } from "./contract.ts";

/**
 * Windows bare-name resolution: npm installs ship `opencode.cmd` shims that
 * Node cannot spawn directly (no shell = EINVAL/ENOENT). Prefer a native
 * `.exe` on PATH, then the Node entry point referenced by the shim
 * (`node_modules/<pkg>/bin/<bin>` — spawned with the current Node, no shell),
 * then `cmd.exe /c <shim>` as a last resort.
 */
export function resolveWin32Executable(
  bin: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): { file: string; args: string[] } | null {
  if (process.platform !== "win32") return null;
  if (/[\\/]/.test(bin) || /\.[a-z0-9]+$/i.test(bin)) return null;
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
        // Native binaries (e.g. @opencode/cli/bin/opencode.exe) spawn directly;
        // extensionless JS entries go through the current Node.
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

/**
 * OpenCode bridge client.
 *
 * Two transports, by design (verified against OpenCode v2.4.4 locally):
 *  - "cli" (default): `opencode run --format json --archived "<prompt>"`.
 *    Works with the current v2 CLI, no server/auth setup needed.
 *  - "server": HTTP against a running `opencode serve` (v1-shaped API:
 *    POST /session, POST /session/:id/message). Newer v2 servers gate /api/*
 *    behind pairing/auth, so the CLI transport is the recommended default.
 *
 * web_fetch / web_search run in-process (fetch) so they keep working even
 * when no OpenCode process is running at all.
 */

export type FetchFn = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface AskResult {
  transport: Settings["transport"];
  text: string;
  sessionId?: string;
}

export interface StatusResult {
  transport: Settings["transport"];
  serverUrl: string;
  opencodeBin: string;
  cliAvailable: boolean;
  cliVersion?: string;
  serverReachable: boolean;
  serverDetail: string;
}

const UA = "GuruDrona/0.1 (+https://github.com/ArasaniRohithReddy/GuruDrona)";

function tail(text: string, max = 4_000): string {
  return text.length > max ? `…${text.slice(-max)}` : text;
}

/** Parse `opencode run --format json` event lines, concatenating text parts. */
export function parseRunJsonOutput(stdout: string): { text: string; sessionId?: string } {
  let text = "";
  let sessionId: string | undefined;
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const event = JSON.parse(trimmed) as { type?: string; sessionID?: string; part?: { type?: string; text?: string } };
      if (typeof event.sessionID === "string") sessionId = event.sessionID;
      if (event.part?.type === "text" && typeof event.part.text === "string") text += event.part.text;
    } catch { /* ignore non-JSON lines */ }
  }
  return { text, sessionId };
}

export function extractMessageText(payload: unknown): string {
  const texts: string[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) { for (const item of node) visit(item); return; }
    if (typeof node !== "object" || node === null) return;
    const record = node as Record<string, unknown>;
    if (record.type === "text" && typeof record.text === "string") texts.push(record.text);
    for (const [key, value] of Object.entries(record)) {
      if (key === "text") continue;
      visit(value);
    }
  };
  visit(payload);
  return texts.join("");
}

function spawnCollect(
  bin: string,
  args: string[],
  opts: { cwd?: string; timeoutMs: number; signal?: AbortSignal; env?: NodeJS.ProcessEnv },
): Promise<{ stdout: string; stderr: string; code: number | null; timedOut: boolean }> {
  return new Promise((resolve, reject) => {
    const env = opts.env ?? process.env;
    const resolved = resolveWin32Executable(bin, args, env);
    const child = spawn(resolved?.file ?? bin, resolved?.args ?? args, {
      cwd: opts.cwd,
      env,
      shell: false,
      windowsHide: true,
      // `opencode run` waits for stdin EOF when stdin is an open pipe; our
      // commands never read stdin, so ignore it (verified live).
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const kill = () => { try { child.kill(); } catch { /* already gone */ } };
    const timer = setTimeout(() => { timedOut = true; kill(); }, opts.timeoutMs);
    const onAbort = () => kill();
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
    child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      reject(error);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      resolve({ stdout, stderr, code, timedOut });
    });
  });
}

export async function cliAvailable(bin: string, timeoutMs = 10_000): Promise<{ available: boolean; version?: string; detail: string }> {
  try {
    const { stdout, stderr, code } = await spawnCollect(bin, ["--version"], { timeoutMs });
    const version = (stdout || stderr).trim().split(/\r?\n/)[0]?.trim();
    return { available: code === 0, version: version || undefined, detail: tail((stdout || stderr).trim(), 300) };
  } catch (error) {
    return { available: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function askViaCli(
  settings: Settings,
  prompt: string,
  signal?: AbortSignal,
): Promise<AskResult> {
  const args = ["run", "--format", "json", "--archived", "--title", "GuruDrona", prompt];
  let spawned;
  try {
    spawned = await spawnCollect(settings.opencodeBin, args, {
      cwd: settings.workspaceRoot.trim() || undefined,
      timeoutMs: settings.askTimeoutMs,
      signal,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`OpenCode binary "${settings.opencodeBin}" was not found on PATH. Install OpenCode (https://opencode.ai/docs/) or set its full path in the plugin's "OpenCode binary" setting.`);
    }
    throw error;
  }
  const { stdout, stderr, code, timedOut } = spawned;
  const { text, sessionId } = parseRunJsonOutput(stdout);
  if (!text.trim()) {
    const hint = timedOut
      ? `Timed out after ${settings.askTimeoutMs}ms (cold OpenCode first runs can be slow — raise "Ask timeout" in plugin settings).`
      : "";
    throw new Error(
      `OpenCode CLI returned no text (exit ${code}). ${hint} ${tail(stderr.trim() || stdout.trim(), 800)}`.trim(),
    );
  }
  return { transport: "cli", text: text.trim(), sessionId };
}

function basicAuthHeader(password: string | undefined): Record<string, string> {
  if (!password) return {};
  const token = Buffer.from(`opencode:${password}`).toString("base64");
  return { Authorization: `Basic ${token}` };
}

export async function serverHealth(
  serverUrl: string,
  password: string | undefined,
  fetchFn: FetchFn = fetch,
  signal?: AbortSignal,
): Promise<{ reachable: boolean; detail: string }> {
  const base = serverUrl.replace(/\/+$/, "");
  for (const path of ["/global/health", "/api/info"]) {
    try {
      const response = await fetchFn(`${base}${path}`, {
        headers: { Accept: "application/json", ...basicAuthHeader(password) },
        signal,
      });
      const body = await response.text().catch(() => "");
      const isJson = /json/i.test(response.headers.get("content-type") ?? "");
      if (response.ok && isJson) return { reachable: true, detail: `${path} -> ${response.status} ${tail(body.trim(), 200)}` };
      if (response.status === 401 || response.status === 403) {
        return { reachable: true, detail: `${path} -> ${response.status} (server up, auth required; CLI transport recommended)` };
      }
      if (path === "/global/health" && response.status === 404) continue;
    } catch (error) {
      if (path === "/api/info") {
        return { reachable: false, detail: error instanceof Error ? error.message : String(error) };
      }
    }
  }
  return { reachable: false, detail: "no JSON health endpoint answered" };
}

export async function askViaServer(
  settings: Settings,
  prompt: string,
  opts: { password?: string; fetchFn?: FetchFn; signal?: AbortSignal } = {},
): Promise<AskResult> {
  const fetchFn = opts.fetchFn ?? fetch;
  const base = settings.serverUrl.replace(/\/+$/, "");
  const headers = { "Content-Type": "application/json", ...basicAuthHeader(opts.password) };
  const created = await fetchFn(`${base}/session`, {
    method: "POST",
    headers,
    body: JSON.stringify({ title: "GuruDrona" }),
    signal: opts.signal,
  });
  if (!created.ok) {
    throw new Error(`OpenCode server /session failed (${created.status}). The v2 server gates this API behind auth/pairing — use the CLI transport instead.`);
  }
  const session = (await created.json().catch(() => ({}))) as { id?: string };
  if (!session.id) throw new Error("OpenCode server did not return a session id");
  const answered = await fetchFn(`${base}/session/${encodeURIComponent(session.id)}/message`, {
    method: "POST",
    headers,
    body: JSON.stringify({ parts: [{ type: "text", text: prompt }] }),
    signal: opts.signal,
  });
  if (!answered.ok) throw new Error(`OpenCode server message failed (${answered.status})`);
  const payload: unknown = await answered.json().catch(() => null);
  const text = extractMessageText(payload).trim();
  if (!text) throw new Error("OpenCode server returned no text");
  return { transport: "server", text, sessionId: session.id };
}

export async function ask(settings: Settings, prompt: string, password?: string, signal?: AbortSignal): Promise<AskResult> {
  return settings.transport === "server"
    ? askViaServer(settings, prompt, { password, signal })
    : askViaCli(settings, prompt, signal);
}

export async function bridgeStatus(settings: Settings, password?: string, signal?: AbortSignal): Promise<StatusResult> {
  const cli = await cliAvailable(settings.opencodeBin);
  const server = await serverHealth(settings.serverUrl, password, fetch, signal).catch((e: unknown) => ({
    reachable: false,
    detail: e instanceof Error ? e.message : String(e),
  }));
  return {
    transport: settings.transport,
    serverUrl: settings.serverUrl,
    opencodeBin: settings.opencodeBin,
    cliAvailable: cli.available,
    cliVersion: cli.version,
    serverReachable: server.reachable,
    serverDetail: server.detail,
  };
}

/* ---------------- web_fetch (in-process, no OpenCode needed) ---------------- */

export function htmlToText(html: string): { title?: string; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim().replace(/\s+/g, " ");
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const text = withoutScripts
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  return { title: title || undefined, text };
}

export async function webFetch(
  url: string,
  opts: { maxChars?: number; fetchFn?: FetchFn; signal?: AbortSignal } = {},
): Promise<{ url: string; title?: string; text: string; truncated: boolean }> {
  const fetchFn = opts.fetchFn ?? fetch;
  const maxChars = Math.min(opts.maxChars ?? LIMITS.maxFetchChars, 200_000);
  const response = await fetchFn(url, {
    headers: { "User-Agent": UA, Accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
    redirect: "follow",
    signal: opts.signal,
  });
  if (!response.ok) throw new Error(`Fetch failed for ${url}: HTTP ${response.status}`);
  const finalUrl = response.url || url;
  const buffer = Buffer.from(await response.arrayBuffer());
  const capped = buffer.length > LIMITS.maxFetchBytes ? buffer.subarray(0, LIMITS.maxFetchBytes) : buffer;
  const raw = capped.toString("utf8");
  const contentType = response.headers.get("content-type") ?? "";
  const converted = /html/i.test(contentType) || /^\s*</.test(raw) ? htmlToText(raw) : { text: raw };
  const truncated = converted.text.length > maxChars || buffer.length > LIMITS.maxFetchBytes;
  return {
    url: finalUrl,
    title: converted.title,
    text: converted.text.slice(0, maxChars),
    truncated,
  };
}

/* ---------------- web_search (provider env keys, else DDG lite) ---------------- */

export interface SearchResult { title: string; url: string; snippet: string; source: string }

function parseDdgLite(html: string, maxResults: number): SearchResult[] {
  const results: SearchResult[] = [];
  const pattern = /<a[^>]+class="result-link"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<td class="result-snippet">([\s\S]*?)<\/td>/gi;
  const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null && results.length < maxResults) {
    let href = match[1] ?? "";
    const uddg = /uddg=([^&]+)/.exec(href)?.[1];
    if (uddg) { try { href = decodeURIComponent(uddg); } catch { /* keep raw */ } }
    results.push({ title: strip(match[2] ?? ""), url: href, snippet: strip(match[3] ?? ""), source: "duckduckgo-lite" });
  }
  return results;
}

export async function webSearch(
  query: string,
  opts: { maxResults?: number; fetchFn?: FetchFn; env?: NodeJS.ProcessEnv; signal?: AbortSignal } = {},
): Promise<{ query: string; source: string; results: SearchResult[] }> {
  const fetchFn = opts.fetchFn ?? fetch;
  const env = opts.env ?? process.env;
  const maxResults = Math.min(opts.maxResults ?? 5, 20);

  if (env.EXA_API_KEY) {
    const response = await fetchFn("https://api.exa.ai/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": env.EXA_API_KEY },
      body: JSON.stringify({ query, numResults: maxResults, type: "auto" }),
      signal: opts.signal,
    });
    if (!response.ok) throw new Error(`Exa search failed (HTTP ${response.status})`);
    const payload = (await response.json()) as { results?: Array<{ title?: string; url?: string; text?: string; snippet?: string }> };
    return {
      query, source: "exa",
      results: (payload.results ?? []).slice(0, maxResults).map((r) => ({
        title: r.title ?? r.url ?? "", url: r.url ?? "", snippet: (r.text ?? r.snippet ?? "").slice(0, 400), source: "exa",
      })),
    };
  }

  if (env.TAVILY_API_KEY) {
    const response = await fetchFn("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: env.TAVILY_API_KEY, query, max_results: maxResults }),
      signal: opts.signal,
    });
    if (!response.ok) throw new Error(`Tavily search failed (HTTP ${response.status})`);
    const payload = (await response.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    return {
      query, source: "tavily",
      results: (payload.results ?? []).slice(0, maxResults).map((r) => ({
        title: r.title ?? r.url ?? "", url: r.url ?? "", snippet: (r.content ?? "").slice(0, 400), source: "tavily",
      })),
    };
  }

  if (env.BRAVE_SEARCH_API_KEY) {
    const response = await fetchFn(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${maxResults}`, {
      headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_SEARCH_API_KEY },
      signal: opts.signal,
    });
    if (!response.ok) throw new Error(`Brave search failed (HTTP ${response.status})`);
    const payload = (await response.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
    return {
      query, source: "brave",
      results: (payload.web?.results ?? []).slice(0, maxResults).map((r) => ({
        title: r.title ?? r.url ?? "", url: r.url ?? "", snippet: (r.description ?? "").slice(0, 400), source: "brave",
      })),
    };
  }

  const response = await fetchFn(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`, {
    headers: { "User-Agent": UA },
    signal: opts.signal,
  });
  if (!response.ok) throw new Error(`Web search failed (HTTP ${response.status}). Set EXA_API_KEY, TAVILY_API_KEY or BRAVE_SEARCH_API_KEY in the server environment for a reliable provider.`);
  const html = await response.text();
  const results = parseDdgLite(html, maxResults);
  if (results.length === 0) {
    throw new Error("No results from the fallback search. Set EXA_API_KEY, TAVILY_API_KEY or BRAVE_SEARCH_API_KEY in the server environment for a reliable provider.");
  }
  return { query, source: "duckduckgo-lite", results };
}

export { spawnCollect };
