#!/usr/bin/env python3
"""แปลง data/*.json (Monitor API) เป็น CSV อ่านง่ายใน data/csv/ (UTF-8 BOM เปิดใน Excel ได้)
ไม่ต้องใช้ token ไม่เรียกเครือข่าย"""
import csv, json, os, sys

# ใช้: python json_to_csv.py [รอบ]   (ค่าเริ่มต้น dec09) อ่าน reports-by-date/<รอบ>/data/*.json
TARGET = sys.argv[1] if len(sys.argv) > 1 else "dec09"
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.abspath(os.path.join(HERE, "..", "..", "reports-by-date", TARGET, "data"))
OUT = os.path.join(SRC, "csv")
os.makedirs(OUT, exist_ok=True)


def load(name):
    with open(os.path.join(SRC, name + ".json"), encoding="utf-8") as f:
        return json.load(f)


def flat(d, prefix=""):
    """dict ซ้อนชั้น -> dict ชั้นเดียว คีย์ต่อด้วย _ ; null -> ''"""
    out = {}
    for k, v in d.items():
        key = prefix + k
        if isinstance(v, dict):
            out.update(flat(v, key + "_"))
        else:
            out[key] = "" if v is None else v
    return out


def write(name, rows, cols=None):
    cols = cols or list(dict.fromkeys(k for r in rows for k in r))
    with open(os.path.join(OUT, name), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    print(f"{name}: {len(rows)} rows")


def kv(section, d):
    return [{"section": section, "metric": k, "value": v} for k, v in flat(d).items()]


sa = load("self-assessment")
write("self_assessment_overview.csv",
      kv("pre", sa["pre"]) + kv("post", sa["post"]) + kv("paired", sa["paired"])
      + [{"section": "cohort", "metric": m, "value": sa[m]} for m in ("both", "preOnly", "postOnly", "minGroup")],
      ["section", "metric", "value"])
# ข้อ 14-17 เป็นข้อ post-only (pre = null) ตัดคอลัมน์ "pre" ที่ว่างออก คอลัมน์ pre_* คงเป็นช่องว่าง
items = []
for i in sa["items"]:
    r = flat(i)
    r.pop("pre", None)
    items.append(r)
write("self_assessment_items.csv", items)
write("self_assessment_by_group.csv",
      [{"dimension": dim, **flat(g)} for dim, key in
       (("age", "byAge"), ("province", "byProvince"), ("district", "byDistrict")) for g in sa[key]])

us = load("usage")
write("usage_overview.csv",
      [{"metric": k, "value": us[k]} for k in ("from", "to", "sessions", "events", "peakActiveSessions5min")],
      ["metric", "value"])
write("usage_funnel.csv",
      [{"step_order": i, "step": k, "sessions": v} for i, (k, v) in enumerate(us["funnel"].items(), 1)])
write("usage_every5min.csv", us["every5min"])
write("usage_top_events.csv", us["topEvents"])

db = load("db-workload")
write("db_workload_overview.csv",
      [{"section": "generatedAt", "metric": "generatedAt", "value": db["generatedAt"]}]
      + kv("pool", db["pool"]) + kv("connections", db["connections"]) + kv("stats", db["stats"]),
      ["section", "metric", "value"])
write("db_workload_tables.csv", db["tables"])

ci = load("client-issues")
write("client_issues.csv", [{"since": ci["since"], "total": ci["total"], "groups": len(ci["groups"])}])
