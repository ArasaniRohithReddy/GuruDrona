# GuruDrona · Online coding

Part of [GuruDrona](https://github.com/ArasaniRohithReddy/GuruDrona), a fork of
[LearnHarness](https://github.com/amosblomqvist/learnharness) by Amos Blomqvist (AGPL-3.0).
Plugin by Arasani Rohith Reddy; execution by
[OnlineCompiler.io](https://onlinecompiler.io) (RunCode Inc.). This plugin is AGPL-3.0.

Run code in the **OnlineCompiler.io sandbox** (46 languages, fresh container
per run, no network) — from the **GuruDrona · Online coding** view, and from
the teaching agents via `gurudrona_run_code_online` / `gurudrona_code_languages`.
Perfect when the learner has no local toolchain installed.

## Providers (yours to configure)

| Provider (Settings) | Endpoint | Auth | Limits (upstream Free plan) |
|---|---|---|---|
| `auto` (default) | key if configured, else guest | — | guest 20 runs/hr · key 100,000 runs/mo |
| `guest` | `POST {base}/api/guest/run-code/` | none | 20 runs/hour/address, 5s/run |
| `api` | `POST {base}/api/run-code-sync/` | `Authorization: <key>` | 100,000 runs/month, no card |
| `off` | — | — | online runs disabled (local coding-questions still works) |

Get a free key: <https://api.onlinecompiler.io/compilers/api-keys/>
(sign in with Google/GitHub; first key is created for you). Then put it in
this plugin's **credentials.json** data file (never in settings):

```json
{ "apiKey": "…" }
```

`apiBaseUrl` is configurable for self-hosted gateways. Friendly language
names (`python`, `cpp`, `java`, `go`, `rust`, `typescript`, `sql`, …) and raw
OnlineCompiler compiler ids (`python-3.14`, `g++-15`, …) are both accepted.

## Honest boundaries

- Remote runs have **no network** and run on OnlineCompiler's machines:
  code and stdin leave this machine. Never send secrets/credentials/personal
  data as code or input.
- Online code **cannot reach localhost or your files** — Floci SDK labs and
  anything touching the learner's machine must run locally (Floci labs
  plugin checkers, upstream coding-questions plugin,
  `gurudrona_run_command` when enabled).
- Guest mode is rate-limited per address; the plugin surfaces
  `runs_left_this_hour` and 429 guidance instead of failing silently.

## Development

```bash
npm run sdk        # generate .sdk types from the host checkout
npm install
npm run build      # -> dist/
npm test
npm run typecheck
```
