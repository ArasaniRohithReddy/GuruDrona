# GuruDrona — attribution and license notice

GuruDrona is a fork of **LearnHarness** by **Amos Blomqvist**
(<https://github.com/amosblomqvist/learnharness>), used under the
**GNU Affero General Public License v3.0** — see [LICENSE](LICENSE).
Upstream copyright and license apply to the whole tree, including this fork's
additions, which are likewise offered under AGPL-3.0.

## What is upstream (Amos Blomqvist)

Everything inherited from `amosblomqvist/learnharness`: the teaching loop
(Measure → Plan → Teach → Practice), persistent knowledge graph, model
providers, desktop/web app, core plugins (flashcards, coding-questions,
drawing-pad, rich-code-blocks), docs, tests and build tooling — except where
a file below says otherwise.

## What GuruDrona adds (Arasani Rohith Reddy)

- `plugins/gurudrona-opencode/` — OpenCode bridge plugin (web search/fetch,
  workspace file tools, opt-in command runner, ask-OpenCode via CLI/server).
- `plugins/gurudrona-floci-labs/` — interactive Floci cloud labs plugin.
- `plugins/gurudrona-coding/` — OnlineCompiler.io online code runner plugin.
- `plugins/gurudrona-certifications/` — certification tracks, mock exams,
  learning games and XP progress plugin. Its feature patterns were inspired
  by a reverse-engineering teardown of MSDEVBUILD Azure
  (`docs/reverse-engineering/msdevbuild-azure.md`); all lesson and question
  content in the plugin is original GuruDrona material.
- `docker-compose.floci.yml`, `docker-compose.floci.windows.yml` — local
  Floci emulator definitions.
- `scripts/floci.ps1`, `scripts/floci.sh` — Floci launchers
  (Docker / native binary / endpoint modes).
- `scripts/gurudrona-sync-upstream.ps1`, `scripts/gurudrona-sync-upstream.sh`,
  `.github/workflows/gurudrona-upstream-check.yml` — upstream sync tooling.
- `docs/gurudrona.md` — GuruDrona guide and approved design decisions.
- Branding throughout the repo (README, docs, UI copy, package/desktop/app
  names, skills and plugin-API names, update-feed owner/repo) and
  `opencode.json`. A few internal identifiers are intentionally unchanged
  for data/protocol compatibility: `LH_*` env vars and `lh:` storage keys,
  the `learnharness` tool namespace / MCP bridge server name, the persisted
  custom-provider binding marker, and functional upstream service URLs
  (community catalog, startup messages, PR #511 credit in desktop-release
  docs).

## Third-party projects (not vendored)

- **Floci** emulator family by the Floci project (MIT) —
  <https://github.com/floci-io> (`floci`, `floci-az`, `floci-gcp`, `floci-cli`).
  GuruDrona only references its published Docker images / release binaries;
  Floci code is not copied into this repository.
- **OpenCode** by Anomaly (<https://github.com/anomalyco/opencode>, MIT).
  The bridge shells out to a locally installed `opencode` binary / server;
  no OpenCode code is vendored.
- **OnlineCompiler.io** code execution API by RunCode Inc.
  (<https://onlinecompiler.io>). The coding plugin calls their published
  REST API (`/api/guest/run-code/`, `/api/run-code-sync/`) with the user's
  own free API key when configured; no OnlineCompiler code is vendored.

All other third-party attributions — upstream and per-plugin — remain in
their original files (e.g. `THIRD-PARTY-LICENSES.txt` generated at plugin
build time, plugin READMEs, `docs/licenses/`).
