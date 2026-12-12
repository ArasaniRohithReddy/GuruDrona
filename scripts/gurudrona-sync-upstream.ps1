<#
.SYNOPSIS
  Sync GuruDrona with upstream LearnHarness (amosblomqvist/learnharness).

.DESCRIPTION
  GuruDrona is a GitHub fork: upstream changes land on upstream/main and we
  merge them into our main. Our own changes are deliberately small and
  isolated (branding in README/package.json/electron-builder.yml, two new
  plugins, compose/scripts/docs), so merges are usually conflict-free.

  Default: fetch + report how far behind we are.
  -Apply: merge upstream/main, then STOP for you to run tests
          (npm ci; npm run plugins:setup; npm run plugins:build-core; npm test)
          and resolve any conflicts in the branding files listed below.

  Conflict-prone files (ours vs upstream) — keep GuruDrona branding + both
  plugin ids in core-plugins.json when resolving:
    README.md, package.json (description), electron-builder.yml
    (productName + publish owner/repo), core-plugins.json, .gitignore
#>
[CmdletBinding()]
param([switch]$Apply)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (git remote get-url upstream 2>$null)) {
  git remote add upstream https://github.com/amosblomqvist/learnharness.git
  Write-Host "[sync] Added upstream remote (amosblomqvist/learnharness)."
}
git fetch upstream --quiet
$behind = @(git log --oneline main..upstream/main)
if ($behind.Count -eq 0) {
  Write-Host "[sync] Already up to date with upstream/main."
  return
}
Write-Host "[sync] upstream/main is $($behind.Count) commit(s) ahead:"
$behind | Select-Object -First 15 | ForEach-Object { Write-Host "  $_" }
if ($behind.Count -gt 15) { Write-Host "  … and $($behind.Count - 15) more (git log --oneline main..upstream/main)" }

if (-not $Apply) {
  Write-Host "[sync] Re-run with -Apply to merge. Tip: also available via GitHub: repo → Sync fork, or the weekly 'GuruDrona upstream check' Action."
  return
}

$dirty = git status --porcelain
if ($dirty) { throw "Working tree is dirty — commit or stash first.`n$dirty" }
git checkout main --quiet
git merge upstream/main --no-edit
Write-Host "[sync] Merged. Now verify + finish:"
Write-Host "  npm ci"
Write-Host "  npm run plugins:setup"
Write-Host "  npm run plugins:build-core"
Write-Host "  npm test"
Write-Host "  # then reinstall/build the desktop app as usual (docs/desktop-release.md)"
