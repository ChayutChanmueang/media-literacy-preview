#!/usr/bin/env bash
# Samples /api/monitor/db-workload and /api/monitor/live every few seconds while a load test runs, to show what limits it
# (DB connections, pool waiting, active queries). Output: one JSON line per sample on stdout.
#   BASE_URL=... PROXY_ARGS="--socks5-hostname 127.0.0.1:1080" scripts/dev/sample-db-workload.sh 5 > samples.jsonl
set -euo pipefail
interval="${1:-5}"
base="${BASE_URL:-https://ageconnect.camt.cmu.ac.th}"
token="$(cat "${ML_TOKEN_FILE:-$HOME/.config/ml-monitor/token}")"
while true; do
  # shellcheck disable=SC2086
  db="$(curl -s -m 15 ${PROXY_ARGS:-} -H "Authorization: Bearer $token" "$base/api/monitor/db-workload" || echo '{}')"
  printf '{"t":"%s","db":%s}\n' "$(date -Iseconds)" "${db:-{\}}"
  sleep "$interval"
done
