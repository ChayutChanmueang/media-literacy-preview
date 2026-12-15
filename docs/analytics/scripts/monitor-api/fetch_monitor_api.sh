#!/usr/bin/env bash
# ดึงข้อมูลรวมจาก Monitor API (/api/monitor/*) เก็บเป็น JSON ลง reports-by-date/<รอบ>/data/
# อ่านอย่างเดียว ไม่พิมพ์ค่า token
#
# ใช้:  fetch_monitor_api.sh [รอบ] [FROM] [TO]
#   รอบ   ชื่อโฟลเดอร์ใต้ reports-by-date (ค่าเริ่มต้น dec09)
#   FROM / TO  เวลา ISO แบบ UTC (ค่าเริ่มต้น = 04:00–10:00Z ของ 2026-12-09 หรือ 11:00–17:00 เวลาไทย)
# ตัวแปรเสริม: MONITOR_ENV_FILE (ไฟล์ env ที่มี MONITOR_API_TOKEN), MONITOR_BASE, EXCLUDE_COHORT
# จากนั้นแปลงเป็น CSV ด้วย json_to_csv.py <รอบ>
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANALYTICS="$HERE/../.."
ROOT="$ANALYTICS/../.."   # root ของโปรเจค media-literacy

TARGET=${1:-dec09}
FROM=${2:-2026-12-09T04:00:00Z}
TO=${3:-2026-12-09T10:00:00Z}
ENV_FILE=${MONITOR_ENV_FILE:-$ROOT/.secrets/config/.env.camt-supa-salf}
BASE=${MONITOR_BASE:-https://ageconnect.camt.cmu.ac.th/api/monitor}
EXCLUDE=${EXCLUDE_COHORT:-zz-test-20261209}

OUT="$ANALYTICS/reports-by-date/$TARGET/data"
mkdir -p "$OUT"
TOK=$(grep -E '^MONITOR_API_TOKEN=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d "\"'\r")
[ -n "$TOK" ] || { echo "ไม่พบ MONITOR_API_TOKEN ใน $ENV_FILE" >&2; exit 1; }

get() { printf 'header = "Authorization: Bearer %s"\n' "$TOK" | curl -sf -m 60 -K - -o "$OUT/$1" "$BASE/$2"; echo "saved $OUT/$1"; }
get self-assessment.json "self-assessment?from=$FROM&to=$TO&excludeCohort=$EXCLUDE"
get usage.json           "usage?from=$FROM&to=$TO&excludeCohort=$EXCLUDE"
get db-workload.json     "db-workload"      # snapshot ณ เวลาที่รัน ไม่ใช่ช่วงกิจกรรม
get client-issues.json   "client-issues"
