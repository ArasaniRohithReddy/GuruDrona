# 🪔 GuruDrona

<p align="center"><strong>Your guru for difficult things — an agent harness for learning, with free hands-on cloud labs and online coding.</strong></p>

<p align="center">
  <a href="https://github.com/ArasaniRohithReddy/GuruDrona/releases/latest">Download</a> ·
  <a href="docs/gurudrona.md">GuruDrona guide</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="https://github.com/ArasaniRohithReddy/GuruDrona/issues">Issues</a>
</p>

GuruDrona uses AI agents to plan and teach lessons from your current
understanding to your goal. It measures what you know, maps the prerequisites,
teaches one reasoning step at a time, drills you until it sticks, and remembers
everything in a persistent knowledge graph — across sessions, on your machine.

## What's new in GuruDrona

- **🔌 OpenCode bridge** (`plugins/gurudrona-opencode`) — your locally
  installed [OpenCode](https://opencode.ai) gives the teaching agents web
  search/fetch, workspace read/write, opt-in command running, and
  ask-OpenCode tools. CLI transport by default; `opencode serve` optional.
- **☁️ Floci cloud labs** (`plugins/gurudrona-floci-labs`) — interactive,
  verified AWS (S3/SQS/DynamoDB), Azure (Blob/Queue/Resource Groups) and GCP
  (Storage/Pub/Sub/Secret Manager) labs against local
  [Floci](https://floci.io) emulators. **No cloud account, no subscription,
  no bill** — with Docker, with the AWS native binary (no Docker needed),
  or against any running endpoint.
- **💻 Online coding** (`plugins/gurudrona-coding`) — run code in 46
  languages in the [OnlineCompiler.io](https://onlinecompiler.io) sandbox:
  guest mode with zero setup, or your own free API key
  (100,000 runs/month). For learners with no local toolchain installed.
- **🎓 Certifications** (`plugins/gurudrona-certifications`) — exam tracks
  (AZ-900 starter curriculum, AI-901 outline) with five-step lessons, a
  timed mock-exam room with per-domain scoring, daily challenges, learning
  games, and XP/levels/streaks/badges. Inspired by MSDEVBUILD Azure; all
  questions are original practice material.
- **🔄 Upstream sync** — weekly check plus one-click merge scripts keep
  upstream improvements flowing in (see [docs/gurudrona.md](docs/gurudrona.md)).

Everything else — the Measure → Plan → Teach → Practice loop, knowledge graph,
bring-your-own-model-key providers (30+), web research, dictation, files,
themes, flashcards/coding-questions/drawing-pad/rich-code-blocks plugins —
comes from upstream and is fully included.

## Install

- **[Latest GuruDrona release](https://github.com/ArasaniRohithReddy/GuruDrona/releases/latest)** —
  Windows `.exe` installer (unsigned), Linux AppImage/.deb.
  macOS builds follow once signing is configured (build from source meanwhile).
- **From source:** `npm ci && npm run plugins:setup && npm run dev`
  → http://localhost:3000 — then pick your models (see
  [Getting started](docs/getting-started.md)) and enable the GuruDrona
  plugins in Settings → Core plugins.

## Quick start with the additions

```bash
# Floci — all three clouds locally, loopback only
docker compose -f docker-compose.floci.yml up -d
# …or AWS without Docker:
./scripts/floci.ps1 up aws -Mode native    # Windows
./scripts/floci.sh up aws --mode native    # macOS/Linux
```

Then open **GuruDrona · Floci labs**, **GuruDrona · OpenCode** (check its
status card against your installed `opencode`), and
**GuruDrona · Online coding** in the sidebar. Full guide:
[docs/gurudrona.md](docs/gurudrona.md).

## Development

```bash
npm ci
npm run plugins:setup
npm run dev        # http://localhost:3000
npm test
```

See [Development](docs/development.md), [Architecture](docs/architecture.md),
and [docs/gurudrona.md](docs/gurudrona.md) for GuruDrona specifics.

## Your keys, your data

- **Your keys and models.** No GuruDrona subscription or markup — billing is
  whatever your chosen provider/CLI charges.
- **Local storage.** Chats, graph, settings and keys live on your machine as
  plain files. Learning records persist across sessions by design.
- **Open source.** GuruDrona is AGPL-3.0 (see below). System prompts are
  visible and editable.

## Credits

GuruDrona is maintained by **Arasani Rohith Reddy**
([@ArasaniRohithReddy](https://github.com/ArasaniRohithReddy)). It is a fork of
[**LearnHarness**](https://github.com/amosblomqvist/learnharness) by
**Amos Blomqvist** — the teaching loop, knowledge graph, desktop/web app and
core plugins are upstream work (17k★ and counting). GuruDrona additions
(OpenCode bridge, Floci labs, online coding, sync tooling) are listed in
[NOTICE-GURUDRONA.md](NOTICE-GURUDRONA.md), which also credits the
third-party services GuruDrona calls (Floci, MIT; OpenCode, MIT;
OnlineCompiler.io).

## License

[AGPL-3.0](LICENSE) — free and open forever. If anything is ever charged for,
it will be for convenience (hosting, managed keys), never for features you
can run locally.
