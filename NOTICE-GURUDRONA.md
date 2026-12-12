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
- `docker-compose.floci.yml`, `docker-compose.floci.windows.yml` — local
  Floci emulator definitions.
- `scripts/floci.ps1`, `scripts/floci.sh` — Floci launchers
  (Docker / native binary / endpoint modes).
- `scripts/gurudrona-sync-upstream.ps1`, `scripts/gurudrona-sync-upstream.sh`,
  `.github/workflows/gurudrona-upstream-check.yml` — upstream sync tooling.
- `docs/gurudrona.md` — GuruDrona guide and approved design decisions.
- User-facing branding (README header, package description, desktop
  `productName`, update-feed owner/repo) and `opencode.json`.
  Internal identifiers (package name `learnharness`, appId, storage paths,
  plugin host APIs) are intentionally unchanged for update/plugin
  compatibility.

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
