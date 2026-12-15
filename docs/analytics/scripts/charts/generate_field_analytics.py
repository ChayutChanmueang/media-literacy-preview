import pandas as pd
import json
import matplotlib.pyplot as plt
import seaborn as sns
import numpy as np
import os
import sys

# Ensure UTF-8 output
sys.stdout.reconfigure(encoding='utf-8')

# Style configuration
plt.style.use('seaborn-v0_8-whitegrid')
plt.rcParams['font.sans-serif'] = ['Leelawadee UI', 'Tahoma', 'DejaVu Sans', 'Arial']
plt.rcParams['axes.unicode_minus'] = False

target_folder = sys.argv[1] if len(sys.argv) > 1 else 'aug19'

script_dir = os.path.dirname(os.path.abspath(__file__))
base_analytics_dir = os.path.abspath(os.path.join(script_dir, '..', '..', 'reports-by-date'))
data_dir = os.path.join(base_analytics_dir, target_folder)

csv_path = os.path.join(data_dir, 'action_logs.csv')
if not os.path.exists(csv_path):
    print(f"❌ Error: Could not find {csv_path}. Please run export_raw_logs.cjs {target_folder} first.")
    sys.exit(1)

print(f"🚀 Processing action logs for field test: {csv_path}")

df = pd.read_csv(csv_path)
df['created_at'] = pd.to_datetime(df['created_at'])
df['created_at_bkk'] = df['created_at'].dt.tz_convert('Asia/Bangkok')

# Filter for the target field date if specified or available
print(f"Total raw records: {len(df):,}")

# Parse payload
def safe_json(x):
    if pd.isna(x):
        return {}
    try:
        return json.loads(x)
    except:
        return {}

df['payload_dict'] = df['payload'].apply(safe_json)

# 1. Timeline Chart
df_time = df.set_index('created_at_bkk')
timeline = df_time.resample('15min').size()

fig, ax = plt.subplots(figsize=(12, 5))
timeline.plot(kind='line', ax=ax, marker='o', color='#2563eb', linewidth=2)
ax.set_title(f"ปริมาณกิจกรรมของผู้ใช้ตามช่วงเวลา (Activity Timeline - {target_folder})", fontsize=13, weight='bold')
ax.set_ylabel("จำนวน Action (ครั้ง)", fontsize=11)
ax.set_xlabel("เวลา (เวลาประเทศไทย)", fontsize=11)
plt.tight_layout()
chart_timeline = os.path.join(data_dir, f"{target_folder}_timeline.png")
plt.savefig(chart_timeline, dpi=180)
plt.close()
print(f"✅ Saved: {chart_timeline}")

# 2. Top Events Chart
top_events = df['event_name'].value_counts().head(12)
fig, ax = plt.subplots(figsize=(10, 6))
top_events.plot(kind='barh', ax=ax, color='#3b82f6', edgecolor='black', linewidth=0.5)
ax.invert_yaxis()
ax.set_title(f"12 เหตุการณ์ (Events) ที่เกิดขึ้นบ่อยที่สุด ({target_folder})", fontsize=13, weight='bold')
ax.set_xlabel("จำนวนครั้งที่ถูกเรียกใช้งาน", fontsize=11)
for i, v in enumerate(top_events):
    ax.text(v + 5, i, f" {v:,}", va='center', fontsize=9, weight='bold')
plt.tight_layout()
chart_events = os.path.join(data_dir, f"{target_folder}_top_events.png")
plt.savefig(chart_events, dpi=180)
plt.close()
print(f"✅ Saved: {chart_events}")

print(f"🎉 Field analytics completed for folder: {data_dir}")
