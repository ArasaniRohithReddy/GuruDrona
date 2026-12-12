#!/usr/bin/env bash
# Sync GuruDrona with upstream LearnHarness (amosblomqvist/learnharness).
#   ./scripts/gurudrona-sync-upstream.sh           # report only
#   ./scripts/gurudrona-sync-upstream.sh --apply   # merge upstream/main
# Our changes are deliberately small/isolated (branding files + two plugins +
# compose/scripts/docs), so merges are usually conflict-free. Conflict-prone
# files: README.md, package.json, electron-builder.yml, core-plugins.json,
# .gitignore — keep GuruDrona branding + both plugin ids when resolving.
# After --apply, verify: npm ci && npm run plugins:setup && npm run plugins:build-core && npm test
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! git remote get-url upstream >/dev/null 2>&1; then
  git remote add upstream https://github.com/amosblomqvist/learnharness.git
  echo "[sync] Added upstream remote (amosblomqvist/learnharness)."
fi
git fetch upstream --quiet
count="$(git rev-list --count main..upstream/main)"
if [ "$count" -eq 0 ]; then
  echo "[sync] Already up to date with upstream/main."
  exit 0
fi
echo "[sync] upstream/main is $count commit(s) ahead:"
git log --oneline main..upstream/main | head -15

if [ "${1:-}" != "--apply" ]; then
  echo "[sync] Re-run with --apply to merge (or use GitHub: Sync fork / the weekly upstream-check Action)."
  exit 0
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "[sync] working tree is dirty — commit or stash first" >&2
  exit 1
fi
git checkout main --quiet
git merge upstream/main --no-edit
echo "[sync] Merged. Verify: npm ci && npm run plugins:setup && npm run plugins:build-core && npm test"
