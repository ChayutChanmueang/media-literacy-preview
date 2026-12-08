# ทดสอบดึงข้อมูล Pre-test และ Post-test

- วันที่ดำเนินการ: 26 พฤศจิกายน 2026
- วัตถุประสงค์: ทดสอบดึงผล Pre-test และ Post-test จากฐานข้อมูล
- สถานะ: ยังดึงข้อมูลไม่สำเร็จ

## สาเหตุ

ตอนรันสคริปต์ ระบบไม่มี `DATABASE_URL` ในไฟล์ `.env`, `.env.local` หรือ environment ของเครื่อง จึงยังเชื่อมฐานข้อมูลไม่ได้

Dependencies ที่สคริปต์ใช้ติดตั้งใน `node_modules` แล้ว แต่ไม่มีการเปลี่ยนแปลง manifest หรือ lockfile

## คำสั่งที่ใช้

```powershell
.\docs\analytics\run_analytics.ps1 `
  -Action AssessmentOnly `
  -Target 2026-11-26-test-data-extraction

.\docs\analytics\run_analytics.ps1 `
  -Action QuizOnly `
  -Target 2026-11-26-test-data-extraction
```

เมื่อตั้งค่า `DATABASE_URL` แล้ว ให้รันคำสั่งทั้งสองอีกครั้งใน directory ของโปรเจกต์

ไฟล์ผลลัพธ์ที่คาดหวัง

- `self_assessment_pre_post_wide.csv`
- `self_assessment_pre_post_long.csv`
- `self_assessment_items.csv`
- `domain5_pre_post_summary.csv`
- `domain5_paired_learner_scores.csv`
- `domain5_question_item_difficulty.csv`
- `domain5_question_distractor_analysis.csv`
- `domain5_quiz_raw_attempts.csv`
- `domain5_quiz_raw_answers.csv`
- `quiz_evaluation_data.json`
- ไฟล์กราฟ Quiz

ไฟล์ README นี้เป็นบันทึกการทดสอบ ไม่ใช่รายงานผลแบบทดสอบจริง
