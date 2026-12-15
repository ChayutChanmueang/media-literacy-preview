const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { loadProjectEnv, shouldUseHttpExport, fetchAnalyticsExport } = require('../lib/http_export_client.cjs');

loadProjectEnv();

const targetFolder = (process.argv[2] && !process.argv[2].startsWith('--')) ? process.argv[2] : 'sep19';
const baseAnalyticsDir = path.resolve(__dirname, '..', '..', 'reports-by-date');
const TARGET_DIR = path.join(baseAnalyticsDir, targetFolder);

const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

function escapeCsv(val) {
  if (val === null || val === undefined) return '';
  let str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function writeCsv(filename, headers, rows) {
  const filePath = path.join(TARGET_DIR, filename);
  const headerLine = headers.join(',');
  const rowLines = rows.map(r => headers.map(h => escapeCsv(r[h])).join(','));
  const content = '\uFEFF' + headerLine + '\n' + rowLines.join('\n') + '\n';
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✅ Saved ${filename} (${rows.length} rows)`);
}

async function exportQuizAnalytics() {
  try {
    if (!fs.existsSync(TARGET_DIR)) {
      fs.mkdirSync(TARGET_DIR, { recursive: true });
    }

    console.log(`🚀 Exporting Pre-test & Post-test Analytics into: ${TARGET_DIR}\n`);

    if (shouldUseHttpExport(process.argv)) {
      console.log('🌐 Using HTTPS export gateway (/api/analytics/export?dataset=quiz)...');
      const csv = await fetchAnalyticsExport({ dataset: 'quiz', format: 'csv' });
      fs.writeFileSync(path.join(TARGET_DIR, 'quiz_answers_export.csv'), csv, 'utf8');
      console.log('✅ Saved quiz_answers_export.csv via HTTPS');
      return;
    }

    // Check if quiz tables exist
    const checkTable = await pool.query(`
      SELECT to_regclass('public.quiz_attempts') as has_attempts,
             to_regclass('public.quiz_questions') as has_questions
    `);
    if (!checkTable.rows[0].has_attempts) {
      console.log('⚠️ public.quiz_attempts table does not exist in this database yet.');
      return;
    }

    const quizData = {};

    // =========================================================================
    // 1. PRE/POST-TEST OVERVIEW & STATS
    // =========================================================================
    const statsQuery = `
      SELECT 
        test_type,
        COUNT(*) as total_attempts,
        COUNT(DISTINCT session_id) as unique_learners,
        ROUND(AVG(score)::numeric, 2) as avg_score,
        MIN(score) as min_score,
        MAX(score) as max_score,
        ROUND(STDDEV(score)::numeric, 2) as std_dev
      FROM public.quiz_attempts
      GROUP BY test_type
      ORDER BY test_type DESC
    `;
    const statsRes = await pool.query(statsQuery);
    quizData.test_stats = statsRes.rows;
    writeCsv('domain5_pre_post_summary.csv', 
      ['test_type', 'total_attempts', 'unique_learners', 'avg_score', 'min_score', 'max_score', 'std_dev'], 
      statsRes.rows);

    // =========================================================================
    // 2. PAIRED PRE-TEST VS POST-TEST SCORES (รายบุคคลเปรียบเทียบก่อน-หลัง)
    // =========================================================================
    const pairedQuery = `
      WITH first_consent AS (
        SELECT session_id, payload,
               ROW_NUMBER() OVER (PARTITION BY session_id ORDER BY created_at ASC) as rn
        FROM public.action_logs
        WHERE event_name = 'consent_submitted'
      )
      SELECT 
        s.id as session_id,
        TO_CHAR(s.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as registered_at,
        COALESCE(c.payload->>'age_range', s.age_range, 'Unknown') as age_range,
        COALESCE(c.payload->>'province', 'ไม่ระบุ') as province,
        COALESCE(c.payload->>'district', s.selected_district, 'ไม่ระบุ') as district,
        COALESCE(c.payload->>'sub_district', s.selected_sub_district, 'ไม่ระบุ') as sub_district,
        COALESCE(s.role, 'elder') as role,
        pre.score as pretest_score,
        TO_CHAR(pre.completed_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as pretest_completed_at,
        post.score as posttest_score,
        TO_CHAR(post.completed_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as posttest_completed_at,
        (post.score - pre.score) as score_difference,
        CASE 
          WHEN (post.score - pre.score) > 0 THEN 'Improved (เพิ่มขึ้น)'
          WHEN (post.score - pre.score) = 0 THEN 'Unchanged (เท่าเดิม)'
          ELSE 'Declined (ลดลง)'
        END as outcome_status,
        ROUND(
          CASE 
            WHEN pre.score = post.score THEN 0
            ELSE ((post.score - pre.score)::numeric / NULLIF(pre.score, 0) * 100)
          END, 2
        ) as percent_gain
      FROM public.quiz_attempts pre
      JOIN public.quiz_attempts post ON pre.session_id = post.session_id
      JOIN public.sessions s ON pre.session_id = s.id
      LEFT JOIN (SELECT session_id, payload FROM first_consent WHERE rn = 1) c ON s.id = c.session_id
      WHERE pre.test_type = 'pretest' AND post.test_type = 'posttest'
      ORDER BY (post.score - pre.score) DESC, post.score DESC
    `;
    const pairedRes = await pool.query(pairedQuery);
    quizData.paired_learners = pairedRes.rows;
    writeCsv('domain5_paired_learner_scores.csv', [
      'session_id', 'registered_at', 'age_range', 'province', 'district', 'sub_district', 'role',
      'pretest_score', 'pretest_completed_at', 'posttest_score', 'posttest_completed_at',
      'score_difference', 'outcome_status', 'percent_gain'
    ], pairedRes.rows);

    // =========================================================================
    // 3. ITEM DIFFICULTY & ACCURACY ANALYSIS (วิเคราะห์ข้อสอบรายข้อ)
    // =========================================================================
    const difficultyQuery = `
      WITH question_stats AS (
        SELECT 
          q.id as question_id,
          q.test_type,
          q.sort_order,
          q.question_text,
          COUNT(qa.id) as total_answers,
          COUNT(CASE WHEN qa.is_correct = true THEN 1 END) as correct_answers,
          ROUND(
            COUNT(CASE WHEN qa.is_correct = true THEN 1 END)::numeric / NULLIF(COUNT(qa.id), 0) * 100, 2
          ) as accuracy_percent
        FROM public.quiz_questions q
        LEFT JOIN public.quiz_answers qa ON q.id = qa.question_id
        GROUP BY q.id, q.test_type, q.sort_order, q.question_text
      )
      SELECT 
        question_id,
        test_type,
        sort_order,
        question_text,
        total_answers,
        correct_answers,
        accuracy_percent,
        CASE 
          WHEN accuracy_percent >= 80 THEN 'ง่ายมาก (Very Easy)'
          WHEN accuracy_percent >= 60 THEN 'ปานกลาง (Moderate)'
          WHEN accuracy_percent >= 40 THEN 'ค่อนข้างยาก (Hard)'
          ELSE 'ยากมาก (Very Hard)'
        END as difficulty_level
      FROM question_stats
      ORDER BY test_type, sort_order, question_id
    `;
    const difficultyRes = await pool.query(difficultyQuery);
    quizData.item_difficulty = difficultyRes.rows;
    writeCsv('domain5_question_item_difficulty.csv', [
      'question_id', 'test_type', 'sort_order', 'question_text', 'total_answers', 'correct_answers', 'accuracy_percent', 'difficulty_level'
    ], difficultyRes.rows);

    // =========================================================================
    // 4. DISTRACTOR ANALYSIS (วิเคราะห์ตัวเลือกคำตอบในแต่ละข้อ)
    // =========================================================================
    const distractorQuery = `
      SELECT 
        q.id as question_id,
        q.test_type,
        q.sort_order,
        q.question_text,
        qo.id as option_id,
        qo.option_text,
        qo.is_correct,
        COUNT(qa.id) as select_count,
        ROUND(
          COUNT(qa.id)::numeric / NULLIF(SUM(COUNT(qa.id)) OVER(PARTITION BY q.id), 0) * 100, 2
        ) as selection_percent
      FROM public.quiz_questions q
      JOIN public.quiz_options qo ON q.id = qo.question_id
      LEFT JOIN public.quiz_answers qa ON qo.id = qa.selected_option_id
      GROUP BY q.id, q.test_type, q.sort_order, q.question_text, qo.id, qo.option_text, qo.is_correct
      ORDER BY q.test_type, q.sort_order, q.id, select_count DESC
    `;
    const distractorRes = await pool.query(distractorQuery);
    quizData.distractor_analysis = distractorRes.rows;
    writeCsv('domain5_question_distractor_analysis.csv', [
      'question_id', 'test_type', 'sort_order', 'question_text', 'option_id', 'option_text', 'is_correct', 'select_count', 'selection_percent'
    ], distractorRes.rows);

    // =========================================================================
    // 5. RAW ATTEMPTS & ANSWERS (ข้อมูลดิบครบทุกแถว)
    // =========================================================================
    const rawAttemptsQuery = `
      SELECT 
        qa.id as attempt_id,
        qa.session_id,
        qa.test_type,
        qa.score,
        TO_CHAR(qa.completed_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as completed_at,
        TO_CHAR(qa.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as created_at
      FROM public.quiz_attempts qa
      ORDER BY qa.created_at ASC
    `;
    const rawAttemptsRes = await pool.query(rawAttemptsQuery);
    writeCsv('domain5_quiz_raw_attempts.csv', [
      'attempt_id', 'session_id', 'test_type', 'score', 'completed_at', 'created_at'
    ], rawAttemptsRes.rows);

    const rawAnswersQuery = `
      SELECT 
        ans.id as answer_id,
        ans.attempt_id,
        att.session_id,
        att.test_type,
        ans.question_id,
        q.question_text,
        ans.selected_option_id,
        opt.option_text as selected_option_text,
        ans.is_correct,
        TO_CHAR(ans.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') as answered_at
      FROM public.quiz_answers ans
      JOIN public.quiz_attempts att ON ans.attempt_id = att.id
      JOIN public.quiz_questions q ON ans.question_id = q.id
      JOIN public.quiz_options opt ON ans.selected_option_id = opt.id
      ORDER BY ans.created_at ASC
    `;
    const rawAnswersRes = await pool.query(rawAnswersQuery);
    writeCsv('domain5_quiz_raw_answers.csv', [
      'answer_id', 'attempt_id', 'session_id', 'test_type', 'question_id', 'question_text',
      'selected_option_id', 'selected_option_text', 'is_correct', 'answered_at'
    ], rawAnswersRes.rows);

    // Save JSON output
    const jsonPath = path.join(TARGET_DIR, 'quiz_evaluation_data.json');
    fs.writeFileSync(jsonPath, JSON.stringify(quizData, null, 2), 'utf8');
    console.log(`✅ Saved aggregated quiz JSON to: ${jsonPath}`);

    console.log('\n🎉 Pre/Post-Test Analytics Export Completed Successfully!');

  } catch (err) {
    console.error('❌ Error exporting Quiz Analytics:', err);
    process.exit(1);
  } finally {
    if (pool) await pool.end();
  }
}

exportQuizAnalytics();
