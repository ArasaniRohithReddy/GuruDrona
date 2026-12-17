# GuruDrona guide

**GuruDrona** — your guru for difficult things. Maintained by
**Arasani Rohith Reddy** as a fork of
[LearnHarness](https://github.com/amosblomqvist/learnharness) by
**Amos Blomqvist** (AGPL-3.0; see [../NOTICE-GURUDRONA.md](../NOTICE-GURUDRONA.md)).

This repo is unrelated to the separate *LearningOS (Drona)* project — different
codebase, different purpose. GuruDrona = LearnHarness's Measure → Plan →
Teach → Practice loop and persistent knowledge graph, plus three things
LearnHarness does not ship:

1. an **OpenCode bridge** (`plugins/gurudrona-opencode`),
2. **Floci cloud labs** (`plugins/gurudrona-floci-labs`) — free, interactive
   AWS/Azure/GCP practice with no cloud subscription, and
3. **online coding** (`plugins/gurudrona-coding`) — run code in 46 languages
   via OnlineCompiler.io, guest mode or your own free API key.

Everything upstream (docs, providers, desktop builds, core plugins) applies
unchanged. Start with [Getting started](getting-started.md) for the base app,
then this page for the GuruDrona additions.

## Approved design decisions (human-ratified)

Recorded so future contributors don't re-guess them (see `AGENTS.md`):

| Decision | Choice |
|---|---|
| Base | Fork upstream (AGPL, credit Amos), add GuruDrona plugins on top — not a clean-room rewrite |
| OpenCode depth | Plugin tools via local OpenCode (CLI transport default, `opencode serve` optional) + local CLI as an LLM provider (`opencode-local`, models from `opencode models`, text turns phase 1) |
| Floci depth | Compose + interactive lab plugin with verified step checkers |
| Coding help | OnlineCompiler.io runner plugin: guest mode zero-config, or the user's own free API key (100k runs/mo); remote runs cannot reach localhost, Floci work stays local |
| Branding | Full rename — GuruDrona everywhere user-visible (app/product/package/desktop/appId, docs, UI copy, skills, plugin-API name, update feed); LearnHarness remains only as credit plus a few internal protocol/storage identifiers (`LH_*` keys, tool namespace, binding marker, upstream service URLs) kept for data compatibility |
| No-Docker users | First-class: AWS native binary, endpoint-only mode, Podman/`DOCKER_HOST`, and predict/manual fallback marking (never a fake pass) |
| Upstream sync | Weekly Action + merge script; small isolated fork diff so merges stay clean |
| Repo | `ArasaniRohithReddy/GuruDrona` (public fork) |

## OpenCode bridge

Plugin: [`plugins/gurudrona-opencode`](../plugins/gurudrona-opencode/README.md).
Settings → **GuruDrona · OpenCode bridge**; sidebar view **GuruDrona · OpenCode**
shows live status and an ask box.

Tools given to the prober/teacher/practice agents:
`gurudrona_web_search`, `gurudrona_web_fetch`, `gurudrona_read_file`,
`gurudrona_write_file`, `gurudrona_run_command` (off by default),
`gurudrona_opencode_ask`, `gurudrona_opencode_status`.

Setup: install OpenCode, configure a provider with it, confirm
`opencode --version` works where the GuruDrona server runs. Transports:

- **CLI (default)** — `opencode run --format json --archived "<prompt>"`.
  Verified against OpenCode v2.4.4 (JSON `text` events). No server/auth setup.
- **Server** — HTTP to a running `opencode serve` (v1-shaped
  `/session` + `/session/:id/message`). Newer v2 servers gate `/api/*` behind
  pairing/auth, so CLI is recommended. Optional password:
  `{"serverPassword": "…"}` in the plugin's `credentials.json` data file.

Web search uses `EXA_API_KEY` / `TAVILY_API_KEY` / `BRAVE_SEARCH_API_KEY` from
the server environment when present, else a DuckDuckGo Lite fallback;
web fetch and file tools work with no OpenCode process running at all.

**OpenCode as an LLM provider** (separate from these tools): when the
`opencode` CLI is installed, an **OpenCode (local CLI)** provider appears
in the model picker with the models `opencode models` advertises —
including free models — with no API key stored in GuruDrona. Turns run
via `opencode run` per turn (text-only in phase 1; no host-tool bridge
yet). See [opencode-cli.md](opencode-cli.md). The upstream OpenCode
Zen/Go cloud providers remain available by saving `OPENCODE_API_KEY`
(Settings → Providers), as before.

## Online coding (no local toolchain? run code online)

Plugin: [`plugins/gurudrona-coding`](../plugins/gurudrona-coding/README.md).
Sidebar **GuruDrona · Online coding**; agents get `gurudrona_run_code_online`
and `gurudrona_code_languages`. Backed by the
[OnlineCompiler.io](https://onlinecompiler.io/docs) code execution API
(46 languages, fresh gVisor sandbox per run, no network):

- **Guest (default, zero setup)** — `POST /api/guest/run-code/`, 20 runs/hour
  per address, 5s/run. Verified live from this repo's smoke test.
- **Your free API key (recommended)** — 100,000 runs/month, no credit card,
  sign in at <https://api.onlinecompiler.io/compilers/api-keys/>, then put
  `{"apiKey": "…"}` in the plugin's `credentials.json` data file. Provider
  setting `auto|guest|api|off`; base URL configurable for self-hosted gateways.
  Friendly names (`python`, `c++`, `java`, `go`, `rust`, `typescript`, `sql`)
  and raw compiler ids (`python-3.14`, `g++-15`) both work.

Boundaries, stated plainly: remote code leaves the machine (never send
secrets), has no network, and **cannot reach localhost** — Floci SDK labs,
local files, and anything touching the learner's machine run locally
(coding-questions plugin, Floci lab checkers, `gurudrona_run_command`).
Upstream's `coding-questions` plugin remains the local-execution path;
this plugin is the no-install path.

## Certifications (exam tracks, mock exams, games)

Plugin: [`plugins/gurudrona-certifications`](../plugins/gurudrona-certifications/README.md).
Sidebar **GuruDrona · Certifications**. Inspired by the free
certification-learning patterns of
[MSDEVBUILD Azure](https://azure.msdevbuild.com) — see the REA teardown in
[reverse-engineering/msdevbuild-azure.md](reverse-engineering/msdevbuild-azure.md)
(evidence ledger E1–E13, adoption mapping, and what was deliberately not
adopted). All GuruDrona lesson/question content is original practice
material, not real exam questions, and the plugin is not affiliated with
Microsoft.

- **Tracks** — AZ-900 full outline (3 exam domains; 12 authored five-step
  lessons: 30-second answer → hands-on → explanation → exam tip → quiz,
  plus the remaining topics as agent-taught lessons) and outline tracks
  for AI-901, AZ-104, AI-200, AI-103, AI-500 and GH-300 taught live by the
  agent. Lessons support read-aloud, bookmarks and per-lesson notes.
- **Mock exam room** — timed full/quick/domain exams with flag-for-review,
  a review grid, resume-after-restart, per-domain score reports on the
  1000-point scale (700 to pass), and single / multi-response /
  build-a-list / dropdown item kinds.
- **Study tools** — smart practice (missed-first), flashcards, interview
  practice by level, a study-plan generator (exam date → day-by-day, mocks
  in the final week), and a practice certificate at the pass score.
- **Simulators & reference** (labelled simulations with invented data) —
  practice Cloud Shell with a cost meter, Architecture Builder with
  rule-based design feedback, What-If scenarios, portal tours, scene
  explorer, and a searchable service/comparison/glossary reference.
  Hands-on cloud skill still runs against the real Floci labs; the
  simulators teach concepts and command order, they are not portals.
- **Games & progress** — daily challenge (seeded, same for everyone that
  day), Lightning Round, Sort It!, Match the Pairs, Who Am I?, term of
  the day, a "next best step" hint, XP/levels (Seed → Guru), daily
  streaks and badges — all stored locally in the plugin data directory.
- **Agent tools** — `gurudrona_cert_progress`, `gurudrona_cert_question`
  (least-seen-first quizzing in sessions, all item kinds),
  `gurudrona_award_xp` (evidence-based, capped). Hands-on steps point at
  real Floci labs and the online-coding runner.

## Floci labs — Azure/GCP/AWS without a subscription

[Floci](https://floci.io) (MIT) emulates real cloud APIs locally:
AWS `floci` :4566 · Azure `floci-az` :4577 · GCP `floci-gcp` :4588.
GuruDrona's lab plugin (sidebar **GuruDrona · Floci labs**) ships 9 labs —
S3, SQS, DynamoDB · Blob, Queue, Resource Groups · GCS, Pub/Sub, Secret
Manager — each step with explanation, commands, and a checker that verifies
against your emulator (endpoint probe or allow-listed `aws`/`az`/`gcloud`
argv; no shell). Progress is stored in the plugin's data directory;
`checked ✓` means verified, `practised (manual)` means self-attested.

### Floci modes (with or without Docker)

| Mode | AWS | Azure | GCP |
|---|---|---|---|
| Docker/Podman Compose | `floci/floci:latest` | `floci/floci-az:latest` | `floci/floci-gcp:latest` |
| Native binary | ✅ `floci-aws-*` releases (verified 2.6.0 assets) | ❌ images only upstream* | ❌ images only upstream* |
| Endpoint-only | any running Floci URL in plugin Settings | same | same |

\* Checked against GitHub releases: `floci-az`/`floci-gcp` publish **zero**
release assets today (Docker Hub images only), while `floci` publishes
`floci-aws-windows-amd64.exe`, `floci-aws-linux-{amd64,arm64}`,
`floci-aws-darwin-{amd64,arm64}` + `sha256sums.txt`. If upstream adds
binaries, `scripts/floci.* native` can be extended the same way.

Start/stop/probe:

```powershell
.\scripts\floci.ps1 status                 # endpoints + docker/native detection
.\scripts\floci.ps1 up all                 # auto: docker → native(AWS) → endpoint
.\scripts\floci.ps1 up aws -Mode native    # download+verify+run floci-aws binary
.\scripts\floci.ps1 down
```
```bash
./scripts/floci.sh status
./scripts/floci.sh up aws --mode native
./scripts/floci.sh down
```
```bash
docker compose -f docker-compose.floci.yml up -d            # all three (loopback only)
docker compose -f docker-compose.floci.yml up -d floci-az   # one cloud
# Windows Docker Desktop: add the named-pipe override
docker compose -f docker-compose.floci.yml -f docker-compose.floci.windows.yml up -d
```

No Docker **and** no emulator reachable? Labs still work in *predict/manual*
mode: answer each step's prediction prompt, run commands when you can, and
mark steps practised — labelled manual, never recorded as verified.
`floci-cli` (`floci start`, `floci az setup`, …; <https://floci.io/install.ps1>)
is also supported by the labs' Azure resource-group lab.

Env vars the check runner injects per cloud: `AWS_ENDPOINT_URL` +
`test`/`test` credentials; `AZURE_STORAGE_CONNECTION_STRING`
(devstoreaccount1 @ `127.0.0.1:4577`); GCP `*_EMULATOR_HOST` +
`GOOGLE_CLOUD_PROJECT=floci-local`. Endpoint overrides live in plugin
Settings (**GuruDrona · Floci labs**). Consoles: `http://localhost:4566/_floci/ui`
(and :4577/:4588 equivalents).

## Keeping in sync with upstream LearnHarness

Latest upstream changes should keep flowing into GuruDrona:

- **Weekly Action** (`.github/workflows/gurudrona-upstream-check.yml`):
  compares fork `main` with `amosblomqvist/learnharness:main`; opens/updates
  one tracking issue when upstream is ahead. Run it manually with
  `sync=true` to merge via the fork `merge-upstream` API.
  ⚠️ GitHub disables schedule triggers in forks — enable Actions once in
  this fork's Actions tab.
- **GitHub UI**: repo home → *Sync fork*.
- **Local script**: `scripts/gurudrona-sync-upstream.ps1` / `.sh`
  (fetch → report → `--apply`/`-Apply` merges `upstream/main`, then you run
  `npm ci; npm run plugins:setup; npm run plugins:build-core; npm test`).

Our fork diff is intentionally small and isolated, so merges are usually
clean. If conflicts appear, resolve keeping GuruDrona branding and both
plugin ids in `core-plugins.json` in: `README.md`, `package.json`,
`electron-builder.yml` (note: update feed points at
`ArasaniRohithReddy/GuruDrona` releases so upstream updates never overwrite
GuruDrona installs), `core-plugins.json`, `.gitignore`.

## Releasing GuruDrona (v0.1.0)

GuruDrona releases use **edition versions** (`v0.1.0`, `v0.2.0`, …): the tag
names the fork edition while the packaged app keeps the upstream-aligned
`package.json` version (0.8.0 at v0.1.0) so upstream plugin compatibility and
sync stay intact. Asset names therefore read `GuruDrona-0.8.0-…`.

Release flow (`.github/workflows/release.yml`, on `v*` tags):

1. **Quality gate** — typecheck, full tests, lint. Tag must be
   `v<packageVersion>` or a GuruDrona edition tag (`v0.1.x`).
2. **Draft** — one draft release for the tag (never auto-published).
3. **Package** — macOS arm64, Windows x64, Linux x64 via electron-builder
   (publishes to the draft; update feed = this repo's Releases, see
   `electron-builder.yml` `publish:`).
   - **macOS signing:** if Apple secrets (`MAC_CSC_LINK`, …) are configured,
     the build is signed+notarized and uploads to the draft. Without them
     (the current fork setup) the workflow logs a warning and builds an
     **unsigned** macOS artifact (`--publish never`, CI artifact only) —
     the draft then holds Windows/Linux assets only.
4. **Verify** — `scripts/verify-release.ts` checks the draft's assets and
   update feeds (`GuruDrona-<version>-…` names). With no macOS assets it
   runs `--skip-mac` and gates the Windows/Linux feeds fully.

Edition-tag mechanics (learned in v0.1.0): electron-builder's GitHub
publisher keys drafts on `v<packageVersion>` (e.g. `v0.8.0`), not on the
edition tag, so the draft job resolves a *publisher draft tag* for
`v0.1.x` pushes and the verifier selects that draft with a
"rename when publishing" warning (|v0.1.0 was published exactly this way:
assets landed in the `v0.8.0` draft, then it was retagged to `v0.1.0` and
published). A human reviews the draft, retags it to the edition tag if
needed, adds notes, and publishes it.

For v0.1.0 the published GitHub Release carries the Windows and Linux
installers plus update feeds; signed macOS installers follow once Apple
signing secrets are configured for the fork (the workflow above then
publishes signed macOS assets to the draft automatically).

First release: push the commit, then tag:

```bash
git tag v0.1.0 && git push origin v0.1.0   # triggers the Desktop release workflow
```

## Development (GuruDrona additions)

```bash
npm ci
npm run plugins:setup     # installs every plugin incl. gurudrona-*
npm run plugins:build-core
npm test
npm run dev               # http://localhost:3000
```

Our plugins ship as **core plugins** (listed in `core-plugins.json`, built by
`plugins:build-core`, listed under Settings → Core plugins; enable them
there). Per-plugin dev/docs/tests: see each plugin's README.

## Security notes

- Plugins are trusted local code (upstream `docs/plugin-authoring.md`).
  `gurudrona_run_command` is off by default; when on, it runs programs with
  your permissions (argument arrays only, no shell).
- Lab checkers run **only** the lab definitions' argv — but always confirm
  the endpoint is your local/loopback or chosen Floci before lab work
  (`gurudrona_floci_status`); never point lab CLIs at real cloud accounts.
- File tools refuse credential files; workspace-root confinement applies
  when a root is configured.
- Floci ports bind to `127.0.0.1` in our Compose file. The Docker socket
  mount exists so Docker-backed Floci services can spawn containers; remove
  those mounts if you only need the core emulated APIs.
