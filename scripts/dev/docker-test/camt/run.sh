#!/usr/bin/env bash
# Rehearsal of the CAMT deployment on local Docker: the real docker/supabase-selfhost stack (Postgres 17.6 image,
# Envoy gateway, no published ports) + the real app compose file + an nginx proxy with default limits in front.
# Synthetic data and throwaway keys only. Nothing here talks to CAMT, Cloud or .secrets.
#
#   run.sh up         build + start                      (app: http://127.0.0.1:18090, bare proxy: :18091)
#   run.sh sql        install docs/sql/admin-data.sql with scripts/db/camt-portainer.cjs (dry run, commit, re-run) + backup/restore
#   run.sh probe      privileges and request size limits through Envoy
#   run.sh e2e [N]    staff accounts, then browser test: login, import N x the 9 Dec data volume, edits, undo,
#                     while a participant keeps doing the research flow
#   run.sh cli        create API keys on /admin/api-keys, use them with scripts/admin-cli.mjs, revoke (after e2e)
#   run.sh backup     back up the filled database and restore it into an empty one
#   run.sh down       delete the stack and its data
#
# Needs docker compose, node, `npm ci`, and the two custom images (docs/wiki/deploy-camt/supabase-single-entry-setup.md).
set -euo pipefail
export MSYS_NO_PATHCONV=1
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$here/../../../.."
envfile="scripts/dev/docker-test/camt/.env"
out="scripts/dev/docker-test/camt/.out"

sb() { docker compose -p ageconnect-supabase-318 --env-file "$envfile" -f docker/supabase-selfhost/docker-compose.yml "$@"; }
app() { docker compose -p ageconnect-ml-318 --env-file "$envfile" -f docker/docker-compose.portainer.yml -f scripts/dev/docker-test/camt/app.override.yml "$@"; }

make_env() {
  [[ -f $envfile ]] && return
  node -e '
const c=require("crypto"),b=o=>Buffer.from(JSON.stringify(o)).toString("base64url"),r=n=>c.randomBytes(n).toString("hex");
const secret=r(32),pg=r(16);
const jwt=role=>{const h=b({alg:"HS256",typ:"JWT"}),p=b({role,iss:"local-test",iat:1700000000,exp:2000000000});return h+"."+p+"."+c.createHmac("sha256",secret).update(h+"."+p).digest("base64url")};
const anon=jwt("anon"),service=jwt("service_role");
const env={POSTGRES_PASSWORD:pg,JWT_SECRET:secret,ANON_KEY:anon,SERVICE_ROLE_KEY:service,DASHBOARD_PASSWORD:r(16),PG_META_CRYPTO_KEY:r(16),
SUPABASE_PUBLIC_URL:"http://127.0.0.1:18090/supabase",API_EXTERNAL_URL:"http://127.0.0.1:18090/supabase/auth/v1",SITE_URL:"http://127.0.0.1:18090",
DOCKERHUB_IMAGE:"mlcamt-app:local",DATABASE_URL:`postgresql://postgres:${pg}@db:5432/postgres`,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:18090/supabase",
NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,MONITOR_API_TOKEN:r(32),ADMIN_EDITOR_EMAILS:"editor@local.test",STAFF_PASSWORD:r(12)};
require("fs").writeFileSync(process.argv[1],Object.entries(env).map(([k,v])=>k+"="+v).join("\n")+"\n",{mode:0o600})' "$envfile"
}

psqlc() { docker exec -i ageconnect-ml-db sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U postgres -X -v ON_ERROR_STOP=1 "$@"' psql "$@"; }

wait_healthy() { # container...
  local c i
  for c in "$@"; do
    for i in $(seq 1 90); do
      [[ "$(docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null)" == healthy ]] && continue 2
      sleep 2
    done
    echo "FAIL  $c did not become healthy"; return 1
  done
}

up() {
  make_env
  sb up -d db rest auth api-gw
  wait_healthy ageconnect-ml-db ageconnect-ml-rest ageconnect-ml-auth ageconnect-ml-envoy
  app up -d --build
  for _ in $(seq 1 60); do [[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:18090/)" == 200 ]] && break; sleep 2; done
  echo "stack is up: http://127.0.0.1:18090"
}

# camt-portainer.cjs talks to the Docker Engine API, which Portainer proxies on CAMT. --local uses the socket,
# so run it in a Linux container (Windows has no /var/run/docker.sock for curl). The container runs as root, so
# hand the files it wrote back to this user: on Linux `docker cp` could not read the dump otherwise.
portainer_tool() {
  local root; root="$(pwd -W 2>/dev/null || pwd)"
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$root:/repo" -w /repo -e OUT="$out" -e OWNER="$(id -u):$(id -g)" node:24-alpine \
    sh -c 'apk add -q curl tar >/dev/null && node scripts/db/camt-portainer.cjs "$@"; rc=$?
           [ ! -d "$OUT" ] || chown -R "$OWNER" "$OUT"; exit $rc' tool "$@" --local
}

sql() {
  mkdir -p "$out"
  echo "== dry run";  portainer_tool schema --file docs/sql/admin-data.sql
  local n; n="$(psqlc -At -c "select count(*) from pg_proc where proname like 'admin\_%'")"
  [[ $n == 0 ]] && echo "PASS  dry run left nothing behind" || echo "FAIL  dry run left $n functions"
  echo "== commit";   portainer_tool schema --file docs/sql/admin-data.sql --commit --out "/repo/$out/before-schema.dump"
  echo "== run again"; portainer_tool schema --file docs/sql/admin-data.sql --commit --skip-backup --confirm-backup
  echo "== restore the backup into an empty database"
  restore_check "$out/before-schema.dump"
}

probe() { docker exec -i --env-file "$envfile" ageconnect-ml-318 node --input-type=module < "$here/probe.mjs"; }

e2e() {
  set -a; . "$envfile"; set +a
  local email users
  users="$(docker exec ageconnect-ml-318 node scripts/staff-admin.mjs users:list)"
  for email in editor@local.test viewer@local.test; do
    grep -q "$email" <<<"$users" || docker exec ageconnect-ml-318 node scripts/staff-admin.mjs users:create --email "$email" --password "$STAFF_PASSWORD" >/dev/null
  done
  node scripts/dev/docker-test/camt/gen-bundle.cjs "$out/bundle-${1:-1}x" "${1:-1}"
  # A participant repeats the research flow for as long as the admin test runs.
  rm -f "$out/players.txt" "$out/stop-players"
  ( while [[ ! -f $out/stop-players ]]; do
      since="$(node -p 'Date.now()')"
      BASE_URL=http://127.0.0.1:18090 SHOT_DIR="$out" node scripts/dev/docker-test/flow.cjs >"$out/flow.log" 2>&1 && rc=0 || rc=1
      echo "$since $(node -p 'Date.now()') $rc" >>"$out/players.txt"
    done ) &
  local players=$! rc=0
  node scripts/dev/docker-test/camt/admin-e2e.cjs "$out/bundle-${1:-1}x" || rc=1
  touch "$out/stop-players"; wait "$players"
  node -e '
const fs=require("fs"),dir=process.argv[1];
const runs=fs.readFileSync(dir+"/players.txt","utf8").trim().split("\n").map(l=>l.split(" ").map(Number));
const windows=JSON.parse(fs.readFileSync(dir+"/import-windows.json"));
const during=runs.filter(([a,b])=>windows.some(([c,d])=>a<d&&b>c));
const failed=runs.filter(r=>r[2]).length;
console.log((failed||!during.length?"FAIL":"PASS")+"  participant flow alongside: "+(runs.length-failed)+"/"+runs.length+" completed, "+during.length+" overlapped an import commit, slowest "+(Math.max(...runs.map(([a,b])=>b-a))/1000).toFixed(1)+" s");
process.exit(failed||!during.length?1:0)' "$out" || rc=1
  return $rc
}

cli() {
  set -a; . "$envfile"; set +a
  node scripts/dev/docker-test/camt/cli-check.cjs
}

# Back up the database as it is now with the Portainer tool and restore it into an empty database.
backup() {
  mkdir -p "$out"
  local since=$SECONDS
  portainer_tool backup --out "/repo/$out/full.dump"
  echo "backup took $((SECONDS - since)) s"
  restore_check "$out/full.dump"
}

restore_check() { # dump file
  local q="select concat_ws('/', (select count(*) from public.sessions), (select count(*) from public.action_logs), (select count(*) from public.self_assessment_answers), (select count(*) from public.self_assessment_items))"
  local since=$SECONDS a b
  docker cp "$1" ageconnect-ml-db:/tmp/restore.dump
  psqlc -q -c "drop database if exists restore_test" -c "create database restore_test"
  # Tables belong to supabase_admin on this image; restoring as postgres fails on every ALTER ... OWNER.
  docker exec ageconnect-ml-db sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_restore -h 127.0.0.1 -U supabase_admin -d restore_test -n public /tmp/restore.dump'
  a="$(psqlc -At -c "$q")"; b="$(psqlc -d restore_test -At -c "$q")"
  [[ $a == "$b" ]] && echo "PASS  restore matches in $((SECONDS - since)) s: sessions/action_logs/answers/items $a" || echo "FAIL  restore: live $a, restored $b"
  psqlc -q -c "drop database restore_test"
  docker exec -u root ageconnect-ml-db rm -f /tmp/restore.dump
}

down() { app down -v --remove-orphans; sb down -v --remove-orphans; rm -rf "$envfile" "$out"; }

case "${1:-}" in
  up) up ;;
  sql) sql ;;
  probe) probe ;;
  e2e) e2e "${2:-1}" ;;
  backup) backup ;;
  cli) cli ;;
  down) down ;;
  *) sed -n '2,16p' "${BASH_SOURCE[0]}"; exit 2 ;;
esac
