#!/usr/bin/env bash
# Throwaway local stack for end-to-end checks: Postgres 15 + PostgREST + nginx (/rest/v1 gateway) + the app built from
# docker/Dockerfile. Isolated compose project "ml-localtest"; nothing else on the machine is touched.
#
#   scripts/dev/docker-test/run.sh up      build + start + apply docs/supabase-schema.sql   (app: http://127.0.0.1:18080)
#   scripts/dev/docker-test/run.sh smoke   API gating + monitor API + client-issue beacon + iOS 15 notice + research flow
#   scripts/dev/docker-test/run.sh down    stop and delete the stack and its data
#   scripts/dev/docker-test/run.sh all     up, smoke, down (down also runs on failure)
#
# Needs docker compose, curl, node, and `npm ci` done in the repo (the smoke step uses @playwright/test).
# Browser: set PW_CHANNEL=chrome to use installed Chrome, otherwise Playwright's own Chromium (npx playwright install chromium).
# The generated .env (test-only keys + monitor token) stays in this folder and is git-ignored; tokens are never printed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
repo="$(cd ../../.. && pwd)"
BASE_URL="${BASE_URL:-http://127.0.0.1:18080}"; export BASE_URL
dc() { docker compose "$@"; }

make_env() {
  [[ -f .env ]] && return
  umask 077
  node -e '
const c=require("crypto"),b=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const secret=c.randomBytes(32).toString("hex");
const jwt=r=>{const h=b({alg:"HS256",typ:"JWT"}),p=b({role:r,iss:"local-test",iat:1700000000,exp:2000000000});return h+"."+p+"."+c.createHmac("sha256",secret).update(h+"."+p).digest("base64url")};
require("fs").writeFileSync(".env",`JWT_SECRET=${secret}\nANON_KEY=${jwt("anon")}\nSERVICE_KEY=${jwt("service_role")}\nMONITOR_API_TOKEN=${c.randomBytes(40).toString("base64url")}\nPGPASS=localtest\n`)'
}

up() {
  make_env
  dc up -d db
  until dc exec -T db pg_isready -U postgres >/dev/null 2>&1; do sleep 2; done
  sleep 3   # init scripts restart the server once; wait for the final instance
  until dc exec -T db pg_isready -U postgres >/dev/null 2>&1; do sleep 2; done
  dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -q < "$repo/docs/supabase-schema.sql"
  dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -q < "$repo/docs/sql/admin-data.sql"
  dc up -d --build web
  for _ in $(seq 1 60); do [[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/")" == 200 ]] && break; sleep 2; done
  echo "stack is up: $BASE_URL"
}

down() { dc down -v --remove-orphans; }

fail=0
check() { # check "name" expected_code curl-args...
  local name="$1" want="$2"; shift 2
  local got; got="$(curl -s -o /dev/null -w '%{http_code}' "$@")"
  if [[ "$got" == "$want" ]]; then echo "PASS  $name ($got)"; else echo "FAIL  $name (got $got, want $want)"; fail=1; fi
}

smoke() {
  make_env
  # shellcheck disable=SC1091
  set -a; . ./.env; set +a
  local auth="Authorization: Bearer $MONITOR_API_TOKEN"
  check "GET /api/action-logs without token is closed" 401 "$BASE_URL/api/action-logs"
  check "monitor without token" 401 "$BASE_URL/api/monitor/live"
  check "monitor with a wrong token" 401 -H "Authorization: Bearer wrong" "$BASE_URL/api/monitor/live"
  for p in live db-workload usage self-assessment client-issues; do check "monitor/$p with token" 200 -H "$auth" "$BASE_URL/api/monitor/$p"; done
  check "GET /api/action-logs with token" 200 -H "$auth" "$BASE_URL/api/action-logs"

  (cd "$repo" && node "scripts/dev/docker-test/old-ios.cjs") || fail=1
  local issues; issues="$(curl -s -H "$auth" "$BASE_URL/api/monitor/client-issues")"
  if grep -q '"unsupported-browser"' <<<"$issues"; then echo "PASS  iOS 15 notice beacon counted"; else echo "FAIL  iOS 15 beacon missing: $issues"; fail=1; fi

  if (cd "$repo" && node "scripts/dev/docker-test/flow.cjs"); then echo "PASS  research flow"; else echo "FAIL  research flow"; fail=1; fi
  local self; self="$(curl -s -H "$auth" "$BASE_URL/api/monitor/self-assessment")"
  if grep -q '"pre":{"sessions":1' <<<"$self" && grep -q '"post":{"sessions":1' <<<"$self"; then echo "PASS  pre/post visible in monitor API"; else echo "FAIL  pre/post not in monitor API"; fail=1; fi
  ((fail == 0)) && echo "ALL PASSED" || { echo "SOME CHECKS FAILED"; return 1; }
}

case "${1:-}" in
  up) up ;;
  smoke) smoke ;;
  down) down ;;
  all) trap down EXIT; up; smoke ;;
  *) sed -n '2,12p' "${BASH_SOURCE[0]}"; exit 2 ;;
esac
