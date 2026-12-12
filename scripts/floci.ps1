<#
.SYNOPSIS
  Start/stop local Floci emulators for GuruDrona labs — with or without Docker.

.DESCRIPTION
  Modes (auto = first that works):
    docker   docker compose -f docker-compose.floci.yml up -d [service]
    native   AWS only: download the checksum-verified floci-aws native binary
             from floci-io/floci releases into .floci-bin\ and run it.
             (floci-az / floci-gcp publish Docker images only upstream —
             for those, use docker/podman or an endpoint you run elsewhere.)
    endpoint Don't start anything; just probe the configured endpoints.

.EXAMPLE
  .\scripts\floci.ps1 status
  .\scripts\floci.ps1 up aws
  .\scripts\floci.ps1 up all -Mode native
  .\scripts\floci.ps1 down
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet("up", "down", "status")]
  [string]$Action,
  [Parameter(Position = 1)]
  [ValidateSet("aws", "azure", "gcp", "all")]
  [string]$Cloud = "all",
  [ValidateSet("auto", "docker", "native", "endpoint")]
  [string]$Mode = "auto"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Compose = Join-Path $Root "docker-compose.floci.yml"
$ComposeWin = Join-Path $Root "docker-compose.floci.windows.yml"
$BinDir = Join-Path $Root ".floci-bin"
$PidFile = Join-Path $BinDir "floci-aws.pid"

$Ports = @{ aws = 4566; azure = 4577; gcp = 4588 }
$Services = @{ aws = "floci"; azure = "floci-az"; gcp = "floci-gcp" }
$Clouds = if ($Cloud -eq "all") { @("aws", "azure", "gcp") } else { @($Cloud) }

function Test-Endpoint([int]$Port) {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/_floci/health" -TimeoutSec 3 -UseBasicParsing
    return $r.StatusCode -lt 500
  } catch {
    try {
      $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 3 -UseBasicParsing
      return $r.StatusCode -lt 500
    } catch { return $false }
  }
}

function Test-Docker {
  return [bool](Get-Command docker -ErrorAction SilentlyContinue)
}

function Invoke-Compose([string[]]$ComposeArgs) {
  $files = @("-f", $Compose)
  if ($IsWindows -or $env:OS -eq "Windows_NT") { $files += @("-f", $ComposeWin) }
  & docker compose @files @ComposeArgs
}

function Get-NativeAsset {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -match "ARM64") { "arm64" } else { "amd64" }
  if ($IsWindows -or $env:OS -eq "Windows_NT") { return "floci-aws-windows-$arch.exe" }
  if ($IsMacOS) { return "floci-aws-darwin-$arch" }
  return "floci-aws-linux-$arch"
}

function Ensure-NativeAws {
  $asset = Get-NativeAsset
  $dest = Join-Path $BinDir $asset
  if (Test-Path $dest) { return $dest }
  New-Item -ItemType Directory -Force $BinDir | Out-Null
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/floci-io/floci/releases/latest" -Headers @{ "User-Agent" = "GuruDrona-floci-script" }
  $entry = $release.assets | Where-Object name -eq $asset | Select-Object -First 1
  if (-not $entry) { throw "Native asset $asset not found in floci release $($release.tag_name)" }
  Write-Host "[floci] Downloading $asset ($($release.tag_name))…"
  Invoke-WebRequest -Uri $entry.browser_download_url -OutFile $dest -UseBasicParsing
  # Verify against the release sha256sums.txt when published.
  try {
    $sums = Invoke-RestMethod -Uri "https://github.com/floci-io/floci/releases/download/$($release.tag_name)/sha256sums.txt" -Headers @{ "User-Agent" = "GuruDrona-floci-script" }
    $line = ($sums -split "`n" | Where-Object { $_ -match [regex]::Escape($asset) } | Select-Object -First 1)
    if ($line) {
      $expected = ($line -split "\s+")[0].Trim().ToLowerInvariant()
      $actual = (Get-FileHash $dest -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($actual -ne $expected) { Remove-Item $dest -Force; throw "Checksum mismatch for $asset (expected $expected, got $actual). Deleted." }
      Write-Host "[floci] Checksum verified."
    }
  } catch [System.Net.WebException] {
    Write-Warning "[floci] Could not fetch sha256sums.txt; continuing with the downloaded binary."
  }
  return $dest
}

function Start-NativeAws {
  $bin = Ensure-NativeAws
  if ((Test-Path $PidFile) -and (Get-Process -Id (Get-Content $PidFile) -ErrorAction SilentlyContinue)) {
    Write-Host "[floci] Native floci-aws already running (pid $(Get-Content $PidFile))."; return
  }
  $env:FLOCI_STORAGE_MODE = "hybrid"
  $log = Join-Path $BinDir "floci-aws.log"
  $proc = Start-Process -FilePath $bin -WorkingDirectory $Root -RedirectStandardOutput $log -RedirectStandardError "$log.err" -PassThru -WindowStyle Hidden
  Set-Content $PidFile $proc.Id
  Write-Host "[floci] Native floci-aws started (pid $($proc.Id), log $log) on :4566"
}

function Show-Status {
  foreach ($c in @("aws", "azure", "gcp")) {
    $up = Test-Endpoint $Ports[$c]
    Write-Host ("{0,-6} http://localhost:{1}  {2}" -f $c, $Ports[$c], $(if ($up) { "reachable" } else { "not reachable" }))
  }
  Write-Host ("docker: {0} | native floci-aws: {1}" -f $(if (Test-Docker) { "available" } else { "not found" }), $(if (Test-Path (Join-Path $BinDir (Get-NativeAsset))) { " downloaded" } else { " not downloaded" }))
}

switch ($Action) {
  "status" { Show-Status; return }

  "down" {
    if (Test-Docker) {
      try { Invoke-Compose @("down") } catch { Write-Warning "[floci] docker compose down failed (daemon not running?) — continuing." }
    }
    if (Test-Path $PidFile) {
      $nativePid = Get-Content $PidFile
      if (Get-Process -Id $nativePid -ErrorAction SilentlyContinue) { Stop-Process -Id $nativePid -Force; Write-Host "[floci] Stopped native floci-aws ($nativePid)" }
      Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    }
    return
  }

  "up" {
    $effective = $Mode
    if ($effective -eq "auto") {
      if (Test-Docker) { $effective = "docker" }
      elseif ($Clouds -contains "aws" -and $Clouds.Count -eq 1) { $effective = "native" }
      else { $effective = "endpoint" }
    }
    switch ($effective) {
      "docker" {
        if (-not (Test-Docker)) { throw "docker not found on PATH. Use -Mode native (AWS) or -Mode endpoint." }
        $svc = @($Clouds | ForEach-Object { $Services[$_] })
        Invoke-Compose (@("up", "-d") + $svc)
      }
      "native" {
        foreach ($c in $Clouds) {
          if ($c -eq "aws") { Start-NativeAws }
          else { Write-Warning "[floci] No native binary is published upstream for $c (Docker images only). Use -Mode docker, or run floci-$c anywhere and use -Mode endpoint." }
        }
      }
      "endpoint" {
        Write-Host "[floci] Endpoint-only mode: probing configured endpoints (start Floci via Docker/native/anywhere, then re-run status)."
      }
    }
    Start-Sleep -Seconds 2
    Show-Status
  }
}
