# GuruDrona · OpenCode bridge

Part of [GuruDrona](https://github.com/ArasaniRohithReddy/GuruDrona), a fork of
[LearnHarness](https://github.com/amosblomqvist/learnharness) by Amos Blomqvist (AGPL-3.0).
This plugin is by Arasani Rohith Reddy and is also AGPL-3.0.

Wires your **local OpenCode** into GuruDrona teaching. The prober, teacher and
practice agents gain these tools:

| Tool | What it does |
|---|---|
| `gurudrona_web_search` | Web search via `EXA_API_KEY` / `TAVILY_API_KEY` / `BRAVE_SEARCH_API_KEY` from the server environment, else a DuckDuckGo Lite fallback |
| `gurudrona_web_fetch` | Fetch a URL and return readable text (in-process; works with no OpenCode running) |
| `gurudrona_read_file` / `gurudrona_write_file` | Workspace files (credential files always refused; workspace-root escapes refused when a root is configured) |
| `gurudrona_run_command` | Run a local program with an argument array — **off by default**, opt-in in settings. No shell. |
| `gurudrona_opencode_ask` | Ask your own OpenCode — CLI transport (`opencode run --format json --archived`) by default, or a running `opencode serve` in server transport |
| `gurudrona_opencode_status` | Is the OpenCode CLI / server actually reachable? Versions and endpoints |

## Setup

1. Install OpenCode and sign in / configure a provider with it (outside GuruDrona):
   <https://opencode.ai/docs/> — `opencode --version` should work on the machine
   running the GuruDrona server.
2. Open the **GuruDrona · OpenCode** view (sidebar) and check **Status**.
3. Optional: set a workspace root so file tools stay inside your project folder,
   and enable *Allow run command* only if you want the teacher to run lab CLIs
   (`aws`/`az`/`gcloud` against local Floci endpoints — see the Floci labs plugin).

## Transports

- **CLI (default)** — spawns `opencode run --format json --archived --title GuruDrona "<prompt>"`.
  Verified against OpenCode v2.4.4: JSON events carry `part.type === "text"` chunks.
  Works today, no server or auth setup.
- **Server** — speaks the v1-shaped HTTP API (`POST /session`,
  `POST /session/:id/message`) to a running `opencode serve`. Newer v2 servers
  gate `/api/*` behind pairing/auth (401 seen locally), so prefer CLI unless
  your server exposes that API. For a password-protected server, put
  `{"serverPassword": "…"}` in this plugin's `credentials.json` data file
  (never in settings).

## Security notes

Plugins are trusted local code (see upstream `docs/plugin-authoring.md`).
`gurudrona_run_command` executes programs with your user permissions when
enabled — that is the point for labs, and why it defaults to off. File tools
refuse credential files (`credentials.json`, `auth.json`, `*-credentials.json`).

## Development

```bash
npm run sdk        # generate .sdk types from the host checkout
npm install
npm run build      # -> dist/
npm test
npm run typecheck
```
