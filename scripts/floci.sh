#!/usr/bin/env bash
# GuruDrona · Floci launcher (macOS/Linux) — with or without Docker.
#
#   ./scripts/floci.sh status
#   ./scripts/floci.sh up [aws|azure|gcp|all] [--mode auto|docker|native|endpoint]
#   ./scripts/floci.sh down
#
# Modes (auto = docker if present, else native for AWS, else endpoint probe):
#   docker    docker compose -f docker-compose.floci.yml up -d [service]
#   native    AWS only: checksum-verified floci-aws native binary from
#             floci-io/floci releases into .floci-bin/. Azure/GCP publish
#             Docker images only upstream — use docker/podman or endpoint.
#   endpoint  Probe http://127.0.0.1:<port> and report; start nothing.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="$ROOT/.floci-bin"
PID_FILE="$BIN_DIR/floci-aws.pid"
ACTION="${1:-status}"
CLOUD="${2:-all}"
MODE="auto"
for arg in "$@"; do
  case "$arg" in
    --mode=*) MODE="${arg#--mode=}" ;;
    --mode) ;;
  esac
done
# simple --mode <value> scan
prev=""
for arg in "$@"; do
  if [ "$prev" = "--mode" ]; then MODE="$arg"; fi
  prev="$arg"
done

port_for() { case "$1" in aws) echo 4566;; azure) echo 4577;; gcp) echo 4588;; esac }
service_for() { case "$1" in aws) echo floci;; azure) echo floci-az;; gcp) echo floci-gcp;; esac }
clouds_for() {
  if [ "$CLOUD" = "all" ]; then echo "aws azure gcp"; else echo "$CLOUD"; fi
}

reachable() {
  local port
  port="$(port_for "$1")"
  curl -fsS -m 3 "http://127.0.0.1:$port/_floci/health" >/dev/null 2>&1 && return 0
  curl -fsS -m 3 "http://127.0.0.1:$port/health" >/dev/null 2>&1 && return 0
  return 1
}

show_status() {
  for c in aws azure gcp; do
    if reachable "$c"; then state="reachable"; else state="not reachable"; fi
    printf '%-6s http://localhost:%s  %s\n' "$c" "$(port_for "$c")" "$state"
  done
  if command -v docker >/dev/null 2>&1; then echo "docker: available"; else echo "docker: not found"; fi
}

native_asset() {
  local os arch
  os="$(uname -s | tr '[:upper:]' '[:lower:]')"
  case "$os" in darwin) os="darwin";; linux) os="linux";; *) os="linux";; esac
  case "$(uname -m)" in arm64|aarch64) arch="arm64";; *) arch="amd64";; esac
  echo "floci-aws-$os-$arch"
}

ensure_native_aws() {
  local asset dest tag url expected actual
  asset="$(native_asset)"
  dest="$BIN_DIR/$asset"
  if [ -x "$dest" ]; then echo "$dest"; return; fi
  mkdir -p "$BIN_DIR"
  tag="$(curl -fsSL -H 'User-Agent: GuruDrona-floci-script' https://api.github.com/repos/floci-io/floci/releases/latest | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)"
  [ -n "$tag" ] || { echo "could not resolve latest floci release" >&2; exit 1; }
  url="https://github.com/floci-io/floci/releases/download/$tag/$asset"
  echo "[floci] Downloading $asset ($tag)…" >&2
  curl -fsSL -o "$dest" "$url"
  if curl -fsSL "https://github.com/floci-io/floci/releases/download/$tag/sha256sums.txt" -o "$BIN_DIR/sha256sums.txt" 2>/dev/null; then
    expected="$(awk -v a="$asset" '$2 == a || $2 == "*"a {print $1}' "$BIN_DIR/sha256sums.txt" | head -1)"
    if [ -n "$expected" ]; then
      actual="$(sha256sum "$dest" 2>/dev/null | awk '{print $1}' || shasum -a 256 "$dest" | awk '{print $1}')"
      if [ "$actual" != "$expected" ]; then
        echo "[floci] checksum mismatch for $asset — deleting" >&2
        rm -f "$dest"
        exit 1
      fi
      echo "[floci] checksum verified" >&2
    fi
  fi
  chmod +x "$dest"
  echo "$dest"
}

start_native_aws() {
  local bin
  bin="$(ensure_native_aws)"
  if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    echo "[floci] native floci-aws already running (pid $(cat "$PID_FILE"))"
    return
  fi
  FLOCI_STORAGE_MODE=hybrid nohup "$bin" >"$BIN_DIR/floci-aws.log" 2>&1 &
  echo $! >"$PID_FILE"
  echo "[floci] native floci-aws started (pid $!, log $BIN_DIR/floci-aws.log) on :4566"
}

case "$ACTION" in
  status)
    show_status ;;
  down)
    if command -v docker >/dev/null 2>&1; then
      docker compose -f "$ROOT/docker-compose.floci.yml" down || true
    fi
    if [ -f "$PID_FILE" ]; then
      kill "$(cat "$PID_FILE")" 2>/dev/null || true
      echo "[floci] stopped native floci-aws"
      rm -f "$PID_FILE"
    fi ;;
  up)
    effective="$MODE"
    if [ "$effective" = "auto" ]; then
      if command -v docker >/dev/null 2>&1; then
        effective="docker"
      elif [ "$CLOUD" = "aws" ]; then
        effective="native"
      else
        effective="endpoint"
      fi
    fi
    case "$effective" in
      docker)
        command -v docker >/dev/null 2>&1 || { echo "docker not found; use --mode native (AWS) or --mode endpoint" >&2; exit 1; }
        svcs=""
        for c in $(clouds_for); do svcs="$svcs $(service_for "$c")"; done
        # shellcheck disable=SC2086
        docker compose -f "$ROOT/docker-compose.floci.yml" up -d $svcs ;;
      native)
        for c in $(clouds_for); do
          if [ "$c" = "aws" ]; then
            start_native_aws
          else
            echo "[floci] no native binary published upstream for $c (Docker images only); use --mode docker or --mode endpoint" >&2
          fi
        done ;;
      endpoint)
        echo "[floci] endpoint-only mode: probing configured endpoints" ;;
      *)
        echo "unknown --mode: $MODE" >&2; exit 2 ;;
    esac
    sleep 2
    show_status ;;
  *)
    echo "usage: floci.sh <up|down|status> [aws|azure|gcp|all] [--mode auto|docker|native|endpoint]" >&2
    exit 2 ;;
esac
