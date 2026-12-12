/** GuruDrona · Online coding — settings, languages, pure guards (browser-safe). */

export type ProviderMode = "auto" | "guest" | "api" | "off";

export interface Settings {
  provider: ProviderMode;
  /** Base URL of the OnlineCompiler.io API (self-hosted gateways welcome). */
  apiBaseUrl: string;
  defaultLanguage: string;
  timeoutMs: number;
}

export const DEFAULT_SETTINGS: Settings = {
  provider: "auto",
  apiBaseUrl: "https://api.onlinecompiler.io",
  defaultLanguage: "python",
  timeoutMs: 35_000,
};

export const LIMITS = {
  maxCodeChars: 64_000,
  maxInputChars: 16_000,
  maxOutputChars: 20_000,
} as const;

/** Friendly name -> OnlineCompiler.io compiler id (verified against their OpenAPI CompilerId enum). */
export const LANGUAGES: Record<string, { label: string; compiler: string }> = {
  python: { label: "Python 3.14", compiler: "python-3.14" },
  py: { label: "Python 3.14", compiler: "python-3.14" },
  "python-pandas": { label: "Python 3.14 (pandas)", compiler: "python-3.14-pandas2" },
  c: { label: "C (GCC 15)", compiler: "gcc-15" },
  cpp: { label: "C++ (G++ 15)", compiler: "g++-15" },
  "c++": { label: "C++ (G++ 15)", compiler: "g++-15" },
  java: { label: "Java (OpenJDK 25)", compiler: "openjdk-25" },
  csharp: { label: "C# (.NET 10)", compiler: "dotnet-csharp-10" },
  "c#": { label: "C# (.NET 10)", compiler: "dotnet-csharp-10" },
  javascript: { label: "JavaScript (Node 24)", compiler: "nodejs-24" },
  js: { label: "JavaScript (Node 24)", compiler: "nodejs-24" },
  node: { label: "JavaScript (Node 24)", compiler: "nodejs-24" },
  typescript: { label: "TypeScript (Deno)", compiler: "typescript-deno" },
  go: { label: "Go 1.26", compiler: "go-1.26" },
  golang: { label: "Go 1.26", compiler: "go-1.26" },
  rust: { label: "Rust 1.93", compiler: "rust-1.93" },
  ruby: { label: "Ruby 4.0", compiler: "ruby-4.0" },
  php: { label: "PHP 8.5", compiler: "php-8.5" },
  sql: { label: "SQL (SQLite 3)", compiler: "sqlite-3" },
  sqlite: { label: "SQL (SQLite 3)", compiler: "sqlite-3" },
  duckdb: { label: "DuckDB 1.5", compiler: "duckdb-1.5" },
  bash: { label: "Bash 5.2", compiler: "bash-5.2" },
  sh: { label: "Bash 5.2", compiler: "bash-5.2" },
  powershell: { label: "PowerShell 7.6", compiler: "powershell-7.6" },
  kotlin: { label: "Kotlin 2.4", compiler: "kotlin-2.4" },
  scala: { label: "Scala 3.10", compiler: "scala-3.10" },
  swift: { label: "Swift 6.4", compiler: "swift-6.4" },
  r: { label: "R 4.6", compiler: "r-4.6" },
  julia: { label: "Julia 1.13", compiler: "julia-1.13" },
  haskell: { label: "Haskell 9.12", compiler: "haskell-9.12" },
  dart: { label: "Dart 3.13", compiler: "dart-3.13" },
  lua: { label: "Lua 5.5", compiler: "lua-5.5" },
  perl: { label: "Perl 5.44", compiler: "perl-5.44" },
  groovy: { label: "Groovy 6.0", compiler: "groovy-6.0" },
  zig: { label: "Zig 0.17", compiler: "zig-0.17" },
  nim: { label: "Nim 2.2", compiler: "nim-2.2" },
};

const COMPILER_IDS = new Set(Object.values(LANGUAGES).map((l) => l.compiler));

export function resolveCompiler(language: string): { compiler: string; label: string } {
  const key = language.trim().toLowerCase();
  const friendly = LANGUAGES[key];
  if (friendly) return friendly;
  if (COMPILER_IDS.has(language.trim())) return { compiler: language.trim(), label: language.trim() };
  const names = [...new Set(Object.values(LANGUAGES).map((l) => l.compiler))].sort().join(", ");
  throw new Error(`Unknown language "${language}". Use a friendly name (${Object.keys(LANGUAGES).slice(0, 12).join(", ")}, …) or a compiler id (${names}).`);
}

export function languageCatalog(): Array<{ name: string; label: string; compiler: string }> {
  const seen = new Set<string>();
  const out: Array<{ name: string; label: string; compiler: string }> = [];
  for (const [name, info] of Object.entries(LANGUAGES)) {
    if (seen.has(info.compiler)) continue;
    seen.add(info.compiler);
    out.push({ name, ...info });
  }
  return out;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function parseSettings(value: unknown): Settings {
  const r = record(value) ?? {};
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (r.provider === "auto" || r.provider === "guest" || r.provider === "api" || r.provider === "off") out.provider = r.provider;
  if (typeof r.apiBaseUrl === "string" && r.apiBaseUrl.trim()) {
    const trimmed = r.apiBaseUrl.trim().replace(/\/+$/, "");
    try {
      const url = new URL(trimmed);
      if (url.protocol === "http:" || url.protocol === "https:") out.apiBaseUrl = trimmed;
    } catch { /* keep default */ }
  }
  if (typeof r.defaultLanguage === "string" && r.defaultLanguage.trim()) {
    try { resolveCompiler(r.defaultLanguage); out.defaultLanguage = r.defaultLanguage.trim(); } catch { /* keep default */ }
  }
  if (typeof r.timeoutMs === "number" && Number.isFinite(r.timeoutMs)) {
    out.timeoutMs = Math.min(120_000, Math.max(5_000, Math.round(r.timeoutMs)));
  }
  return out;
}

export function parseSettingChange(value: unknown): { key: keyof Settings; value: Settings[keyof Settings] } {
  const r = record(value);
  if (!r || typeof r.key !== "string" || !("value" in r)) throw new Error("Expected {key, value} setting change");
  const key = r.key as keyof Settings;
  if (!(key in DEFAULT_SETTINGS)) throw new Error(`Unknown setting: ${r.key}`);
  return { key, value: parseSettings({ ...DEFAULT_SETTINGS, [key]: r.value })[key] };
}

export function requireText(value: unknown, field: string, maxChars: number, allowEmpty = false): string {
  if (typeof value !== "string" || (!allowEmpty && !value.trim())) throw new Error(`Expected a non-empty ${field}`);
  if (typeof value === "string" && value.length > maxChars) throw new Error(`${field} is too long (max ${maxChars} characters)`);
  return typeof value === "string" ? value : "";
}
