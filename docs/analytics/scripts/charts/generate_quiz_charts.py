import json
import os
import sys
import matplotlib.pyplot as plt
import numpy as np

# Ensure UTF-8 output
sys.stdout.reconfigure(encoding='utf-8')

# Style configuration
plt.style.use('seaborn-v0_8-whitegrid')
plt.rcParams['font.sans-serif'] = ['Leelawadee UI', 'Tahoma', 'DejaVu Sans', 'Arial']
plt.rcParams['axes.unicode_minus'] = False

target_folder = sys.argv[1] if len(sys.argv) > 1 else 'sep19'

script_dir = os.path.dirname(os.path.abspath(__file__))
base_analytics_dir = os.path.abspath(os.path.join(script_dir, '..', '..', 'reports-by-date'))
output_dir = os.path.join(base_analytics_dir, target_folder)

json_path = os.path.join(output_dir, 'quiz_evaluation_data.json')
if not os.path.exists(json_path):
    print(f"⚠️ Notice: Could not find {json_path}. Please run export_quiz_analytics.cjs first.")
    sys.exit(0)

with open(json_path, 'r', encoding='utf-8') as f:
    data = json.load(f)

paired_learners = data.get('paired_learners', [])
test_stats = data.get('test_stats', [])
item_difficulty = data.get('item_difficulty', [])

if not paired_learners and not test_stats:
    print("⚠️ No quiz attempt records found in dataset to generate charts.")
    sys.exit(0)

print(f"🚀 Generating Pre/Post-Test evaluation charts for: {output_dir}")

# ==============================================================================
# CHART 1: Pre-test vs Post-test Mean Comparison & Improvement Breakdown
# ==============================================================================
if paired_learners:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 6))

    pre_scores = [float(p['pretest_score']) for p in paired_learners]
    post_scores = [float(p['posttest_score']) for p in paired_learners]
    avg_pre = np.mean(pre_scores)
    avg_post = np.mean(post_scores)

    # Subplot 1: Bar Chart of Mean Scores
    bars = ax1.bar(['ก่อนเรียน (Pre-test)', 'หลังเรียน (Post-test)'], [avg_pre, avg_post],
                   color=['#3b82f6', '#10b981'], width=0.5, edgecolor='black', linewidth=0.5)
    ax1.set_title(f"คะแนนเฉลี่ยก่อนเรียน vs หลังเรียน (Paired N = {len(paired_learners)} คน)", fontsize=13, weight='bold', pad=15)
    ax1.set_ylabel("คะแนนเฉลี่ย", fontsize=11)
    ax1.set_ylim(0, max(max(avg_pre, avg_post) * 1.25, 10))

    for bar in bars:
        h = bar.get_height()
        ax1.text(bar.get_x() + bar.get_width()/2, h + 0.2, f"{h:.2f} คะแนน", ha='center', va='bottom', fontsize=11, weight='bold')

    diff = avg_post - avg_pre
    diff_pct = (diff / avg_pre * 100) if avg_pre > 0 else 0
    ax1.annotate(f"พัฒนาการเฉลี่ย: +{diff:.2f} คะแนน (+{diff_pct:.1f}%)",
                 xy=(0.5, 0.88), xycoords='axes fraction', ha='center',
                 fontsize=10, weight='bold', bbox=dict(boxstyle="round,pad=0.3", fc="#ecfdf5", ec="#059669", lw=1.2))

    # Subplot 2: Improvement Distribution Donut
    improved = sum(1 for p in paired_learners if float(p['score_difference']) > 0)
    unchanged = sum(1 for p in paired_learners if float(p['score_difference']) == 0)
    declined = sum(1 for p in paired_learners if float(p['score_difference']) < 0)

    cat_labels = ['คะแนนเพิ่มขึ้น (Improved)', 'คะแนนเท่าเดิม (Unchanged)', 'คะแนนลดลง (Declined)']
    cat_vals = [improved, unchanged, declined]
    cat_colors = ['#10b981', '#6b7280', '#ef4444']

    non_zero = [(l, v, c) for l, v, c in zip(cat_labels, cat_vals, cat_colors) if v > 0]
    if non_zero:
        labels, vals, colors = zip(*non_zero)
        ax2.pie(vals, labels=labels, autopct='%1.1f%%', startangle=140, colors=colors,
                wedgeprops=dict(width=0.45, edgecolor='white', linewidth=2), pctdistance=0.75)
    ax2.set_title("สัดส่วนผลลัพธ์พัฒนาการของผู้เรียนรายบุคคล", fontsize=13, weight='bold', pad=15)

    plt.tight_layout()
    chart1_path = os.path.join(output_dir, 'quiz_pre_post_comparison.png')
    plt.savefig(chart1_path, dpi=200)
    plt.close()
    print(f"✅ Saved Comparison Chart: {chart1_path}")

# ==============================================================================
# CHART 2: Item Accuracy & Difficulty (Pre vs Post per Question)
# ==============================================================================
if item_difficulty:
    pre_items = {d['question_id']: d for d in item_difficulty if d['test_type'] == 'pretest'}
    post_items = {d['question_id']: d for d in item_difficulty if d['test_type'] == 'posttest'}

    all_q_ids = sorted(list(set(list(pre_items.keys()) + list(post_items.keys()))))
    
    if all_q_ids:
        fig, ax = plt.subplots(figsize=(13, 6))
        x = np.arange(len(all_q_ids))
        width = 0.35

        pre_acc = [float(pre_items[q]['accuracy_percent']) if q in pre_items else 0 for q in all_q_ids]
        post_acc = [float(post_items[q]['accuracy_percent']) if q in post_items else 0 for q in all_q_ids]

        rects1 = ax.bar(x - width/2, pre_acc, width, label='ก่อนเรียน (Pre-test)', color='#3b82f6', edgecolor='black', linewidth=0.5)
        rects2 = ax.bar(x + width/2, post_acc, width, label='หลังเรียน (Post-test)', color='#10b981', edgecolor='black', linewidth=0.5)

        ax.set_ylabel('ความถูกต้อง (%)', fontsize=11, weight='bold')
        ax.set_title('ความถูกต้องของข้อสอบรายข้อ (Item Accuracy Rate: Pre vs Post)', fontsize=13, weight='bold', pad=15)
        ax.set_xticks(x)
        ax.set_xticklabels(all_q_ids, rotation=0, fontsize=10, weight='bold')
        ax.set_ylim(0, 115)
        ax.legend(loc='upper right', frameon=True)

        for rect in rects1:
            h = rect.get_height()
            if h > 0:
                ax.text(rect.get_x() + rect.get_width()/2, h + 1, f"{h:.0f}%", ha='center', va='bottom', fontsize=8)
        for rect in rects2:
            h = rect.get_height()
            if h > 0:
                ax.text(rect.get_x() + rect.get_width()/2, h + 1, f"{h:.0f}%", ha='center', va='bottom', fontsize=8, weight='bold')

        plt.tight_layout()
        chart2_path = os.path.join(output_dir, 'quiz_item_difficulty.png')
        plt.savefig(chart2_path, dpi=200)
        plt.close()
        print(f"✅ Saved Item Difficulty Chart: {chart2_path}")

print("🎉 Quiz charts generated successfully!")
