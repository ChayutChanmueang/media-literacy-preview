-- Postgres schema for the Media Literacy project
-- Matches the self-hosted Supabase DBs (100.75.225.202, 100.75.146.233) as checked on 2026-10-28:
-- column order, constraints and indexes are what those databases actually have.
-- Every table has RLS enabled with no policies, so anon/authenticated (PostgREST)
-- cannot read or write rows. The Next.js server calls PostgREST with the service role key
-- (docs/software/13). It does not open a Postgres connection.

-- Anonymous session tracking (one row per device/browser)
CREATE TABLE IF NOT EXISTS public.sessions (
    id UUID PRIMARY KEY, -- generated on client (v4 UUID)
    age_range TEXT NOT NULL, -- e.g. "50-59", "60-69", "70-79", "80+"; 'unknown' when created by a log before consent
    role TEXT DEFAULT 'elder', -- 'elder' | 'leader'
    location_consent BOOLEAN NOT NULL DEFAULT false,
    selected_district TEXT,
    selected_sub_district TEXT,
    gps_latitude NUMERIC, -- unused: GPS lookup was removed (FB-2026-08-18), always NULL
    gps_longitude NUMERIC, -- unused: always NULL
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    device_metadata JSONB DEFAULT '{}'::jsonb, -- added later by scripts/db/migrate-db.cjs
    app_mode TEXT NOT NULL DEFAULT 'normal', -- 'normal' | 'research'
    cohort_code TEXT
);

-- User access logs (no rows are written in practice)
CREATE TABLE IF NOT EXISTS public.page_views (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.sessions(id),
    page_path TEXT NOT NULL,
    referrer TEXT,
    duration_seconds INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Asynchronous event analytics
CREATE TABLE IF NOT EXISTS public.action_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.sessions(id),
    event_name TEXT NOT NULL, -- e.g., 'skip_video', 'enter_question', 'toggle_audio', etc.
    page_url TEXT,
    payload JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Course progression
CREATE TABLE IF NOT EXISTS public.lesson_progress (
    session_id UUID REFERENCES public.sessions(id) NOT NULL,
    lesson_id TEXT NOT NULL,
    video_completed_at TIMESTAMPTZ,
    game_completed_at TIMESTAMPTZ,
    PRIMARY KEY (session_id, lesson_id)
);

-- Per-game leaderboard registry and score history
CREATE TABLE IF NOT EXISTS public.game_id (
    gid VARCHAR PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    name VARCHAR NOT NULL
);

CREATE TABLE IF NOT EXISTS public.player_info (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    name VARCHAR NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 30),
    gid VARCHAR REFERENCES public.game_id(gid) NOT NULL,
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 1000000),
    player_uuid UUID NOT NULL,
    attempt_uuid UUID NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS player_info_leaderboard_idx
    ON public.player_info(gid, score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS player_info_player_uuid_idx
    ON public.player_info(player_uuid);

INSERT INTO public.game_id (gid, name)
VALUES
    ('G1', 'จริงหรือมั่ว?'),
    ('G2', 'จับสัญญาณมิจ'),
    ('G3', 'AI หรือ คน?'),
    ('G5', 'กางโล่กู้ชีพ'),
    ('G6', 'จำลองแชท LINE'),
    ('G13', 'ต่อไอติมฝึกสมอง'),
    ('G15', 'ลองถามเอไอ'),
    ('G16', 'คิดก่อนโพสต์'),
    ('G17', 'โล่กันโกง'),
    ('G18', 'จำให้ขึ้นใจ'),
    ('G19', 'เรียงผลไม้'),
    ('G20', 'ผักบุ้งลอยฟ้า')
ON CONFLICT (gid) DO UPDATE SET name = EXCLUDED.name;

-- Legacy multiple-choice pretest/posttest (/pretest, /posttest; not used by research mode)
CREATE TABLE IF NOT EXISTS public.quiz_questions (
    id TEXT PRIMARY KEY, -- e.g. 'pre-q1', 'post-q1'
    test_type TEXT NOT NULL CHECK (test_type IN ('pretest', 'posttest')),
    question_text TEXT NOT NULL,
    media_url TEXT, -- image or video URL
    explanation TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id TEXT REFERENCES public.quiz_questions(id) NOT NULL,
    option_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- No UNIQUE (session_id, test_type) on the live DBs, so the ON CONFLICT upsert in
-- src/app/api/quiz-attempts/route.ts fails there; the route is legacy-only.
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.sessions(id) NOT NULL,
    test_type TEXT NOT NULL CHECK (test_type IN ('pretest', 'posttest')),
    score INTEGER NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID REFERENCES public.quiz_attempts(id) NOT NULL,
    question_id TEXT REFERENCES public.quiz_questions(id) NOT NULL,
    selected_option_id UUID REFERENCES public.quiz_options(id) NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_id ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_info ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Staff data export (docs/software/12-data-export-page.md)
-- The export reads tables that already exist (via the ml_functions edge function).
-- It does not create a table to store the report.
-- Run on BOTH databases before deploying an image that writes player_info.session_id:
-- scripts/db/migrate-data-export.cjs
-- ============================================================================

-- Ties each leaderboard play to its session. NULL for old rows the backfill
-- (scripts/db/backfill-leaderboard-session.cjs) could not match.
ALTER TABLE public.player_info
    ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES public.sessions(id),
    ADD COLUMN IF NOT EXISTS session_link TEXT CHECK (session_link IN ('exact', 'matched'));
CREATE INDEX IF NOT EXISTS player_info_session_id_idx ON public.player_info(session_id);

-- ============================================================================
-- Research mode: pre/post self-assessment
-- Reuses public.sessions (participant, demographics, pre<->post key) and
-- public.action_logs (behaviour events, backfill source) unchanged.
-- ============================================================================

-- 1) Item catalogue: which statement text an item id meant in a given set
CREATE TABLE IF NOT EXISTS public.self_assessment_item_sets (
    item_set TEXT PRIMARY KEY,                          -- 'sa-v1'
    item_count SMALLINT NOT NULL CHECK (item_count > 0),  -- used by views to flag incomplete sets
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.self_assessment_items (
    item_set TEXT NOT NULL REFERENCES public.self_assessment_item_sets(item_set) ON DELETE RESTRICT,
    item_id TEXT NOT NULL,                              -- 'sa-01'
    text TEXT NOT NULL,
    sort_order SMALLINT NOT NULL,                       -- order in the JSON file (= display order since 2026-12-08; shuffled before)
    PRIMARY KEY (item_set, item_id),
    UNIQUE (item_set, sort_order)
);

-- 2) One row per press of "submit"
CREATE TABLE IF NOT EXISTS public.self_assessment_submissions (
    submission_uuid UUID PRIMARY KEY,                   -- client crypto.randomUUID(); idempotency key
    session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE RESTRICT,
    phase TEXT NOT NULL CHECK (phase IN ('pre', 'post')),
    item_set TEXT NOT NULL REFERENCES public.self_assessment_item_sets(item_set) ON DELETE RESTRICT,
    started_at TIMESTAMPTZ,                             -- client clock: questions page opened
    submitted_at TIMESTAMPTZ NOT NULL,                  -- client clock: submit pressed
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),     -- server clock
    app_mode TEXT CHECK (app_mode IN ('normal', 'research')),  -- NULL only for backfill
    app_version TEXT,
    is_dev_skip BOOLEAN NOT NULL DEFAULT false,
    source TEXT NOT NULL DEFAULT 'client' CHECK (source IN ('client', 'backfill')),
    source_log_id UUID,                                 -- action_logs.id the backfill row came from
    client_meta JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(client_meta) = 'object'),
    UNIQUE (submission_uuid, item_set),                 -- target of the answers FK below
    CHECK (started_at IS NULL OR started_at <= submitted_at),
    CHECK (source = 'backfill' OR app_mode IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_sa_submissions_session_phase
    ON public.self_assessment_submissions(session_id, phase, submitted_at);

-- Pre and post once per session (live, non-test rows only; old backfilled repeats are allowed)
CREATE UNIQUE INDEX IF NOT EXISTS uq_sa_submissions_once_per_phase
    ON public.self_assessment_submissions(session_id, phase)
    WHERE source = 'client' AND NOT is_dev_skip;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sa_submissions_source_log
    ON public.self_assessment_submissions(source_log_id)
    WHERE source_log_id IS NOT NULL;

-- 3) One row per answered item
CREATE TABLE IF NOT EXISTS public.self_assessment_answers (
    submission_uuid UUID NOT NULL,
    item_set TEXT NOT NULL,
    item_id TEXT NOT NULL,
    value SMALLINT NOT NULL,
    shown_position SMALLINT NOT NULL CHECK (shown_position >= 1),   -- 1 = first on screen
    PRIMARY KEY (submission_uuid, item_id),
    UNIQUE (submission_uuid, shown_position),
    FOREIGN KEY (submission_uuid, item_set)
        REFERENCES public.self_assessment_submissions(submission_uuid, item_set) ON DELETE CASCADE,
    FOREIGN KEY (item_set, item_id)
        REFERENCES public.self_assessment_items(item_set, item_id) ON DELETE RESTRICT,
    CHECK (value BETWEEN 1 AND 5)
);

-- 4) Analysis views (security_invoker so they never bypass the tables' RLS)
CREATE OR REPLACE VIEW public.self_assessment_primary
WITH (security_invoker = true) AS
SELECT DISTINCT ON (session_id, phase) *
FROM public.self_assessment_submissions
WHERE NOT is_dev_skip
ORDER BY session_id, phase, submitted_at, received_at;

CREATE OR REPLACE VIEW public.self_assessment_scores
WITH (security_invoker = true) AS
SELECT s.submission_uuid, s.session_id, s.phase, s.item_set, s.submitted_at,
       count(a.*)                       AS answered,
       sum(a.value)                     AS total,
       round(avg(a.value), 2)           AS mean,
       count(a.*) = st.item_count       AS is_complete,
       count(DISTINCT a.value) = 1      AS is_straight_line
FROM public.self_assessment_primary s
JOIN public.self_assessment_item_sets st USING (item_set)
LEFT JOIN public.self_assessment_answers a USING (submission_uuid)
GROUP BY s.submission_uuid, s.session_id, s.phase, s.item_set, s.submitted_at, st.item_count;

CREATE OR REPLACE VIEW public.self_assessment_pairs
WITH (security_invoker = true) AS
SELECT pre.session_id, pre.item_set,
       pre.submission_uuid AS pre_submission, post.submission_uuid AS post_submission,
       pre.total AS pre_total, post.total AS post_total, post.total - pre.total AS diff,
       pre.is_straight_line AS pre_straight_line, post.is_straight_line AS post_straight_line,
       post.item_set AS post_item_set                   -- item_set above is the pre set
FROM public.self_assessment_scores pre
JOIN public.self_assessment_scores post
  ON post.session_id = pre.session_id AND post.phase = 'post'
  -- the post set must hold every pre item with the same text (same set, or sa-v1 pre → sa-v1-post post,
  -- which adds program-feedback items sa-13…sa-15 that count toward post_total)
 AND NOT EXISTS (
       SELECT 1 FROM public.self_assessment_items pi
       WHERE pi.item_set = pre.item_set
         AND NOT EXISTS (SELECT 1 FROM public.self_assessment_items qi
                         WHERE qi.item_set = post.item_set AND qi.item_id = pi.item_id AND qi.text = pi.text))
WHERE pre.phase = 'pre' AND pre.is_complete AND post.is_complete;

-- 5) Server-only access (the Next.js server calls these tables with the service role key)
ALTER TABLE public.self_assessment_item_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_assessment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_assessment_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
    public.self_assessment_item_sets, public.self_assessment_items,
    public.self_assessment_submissions, public.self_assessment_answers,
    public.self_assessment_primary, public.self_assessment_scores, public.self_assessment_pairs
FROM anon, authenticated;

-- Seed: item set sa-v1 = src/data/self-assessment-items-v1.json (retired; add a new item_set whenever the items file changes)
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v1', 12)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v1', 'sa-01', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันใน LINE อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 1),
    ('sa-v1', 'sa-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v1', 'sa-03', 'ฉันไม่ส่งต่อข้อมูลในกลุ่ม LINE ถ้ายังไม่แน่ใจว่าเป็นความจริง', 3),
    ('sa-v1', 'sa-04', 'ฉันรู้ว่า AI สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 4),
    ('sa-v1', 'sa-05', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก AI ได้', 5),
    ('sa-v1', 'sa-06', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย AI หรือไม่', 6),
    ('sa-v1', 'sa-07', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 7),
    ('sa-v1', 'sa-08', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 8),
    ('sa-v1', 'sa-09', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ หรือโรงพยาบาล', 9),
    ('sa-v1', 'sa-10', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใดๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 10),
    ('sa-v1', 'sa-11', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 11),
    ('sa-v1', 'sa-12', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 12)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v1-post = the post-test (sa-v1's 12 items + postOnly sa-13…sa-15 in the same v1 JSON file)
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v1-post', 15)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v1-post', 'sa-01', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันใน LINE อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 1),
    ('sa-v1-post', 'sa-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v1-post', 'sa-03', 'ฉันไม่ส่งต่อข้อมูลในกลุ่ม LINE ถ้ายังไม่แน่ใจว่าเป็นความจริง', 3),
    ('sa-v1-post', 'sa-04', 'ฉันรู้ว่า AI สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 4),
    ('sa-v1-post', 'sa-05', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก AI ได้', 5),
    ('sa-v1-post', 'sa-06', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย AI หรือไม่', 6),
    ('sa-v1-post', 'sa-07', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 7),
    ('sa-v1-post', 'sa-08', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 8),
    ('sa-v1-post', 'sa-09', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ หรือโรงพยาบาล', 9),
    ('sa-v1-post', 'sa-10', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใดๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 10),
    ('sa-v1-post', 'sa-11', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 11),
    ('sa-v1-post', 'sa-12', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 12),
    ('sa-v1-post', 'sa-13', 'ละครสั้นช่วยให้ฉันเข้าใจวิธีสังเกตกลโกงออนไลน์ ข่าวปลอม และสื่อที่สร้างด้วย AI', 13),
    ('sa-v1-post', 'sa-14', 'บทเรียนในเว็บแอปพลิเคชันช่วยเพิ่มความรู้เกี่ยวกับการป้องกันตนเองจากมิจฉาชีพ ข่าวปลอม และสื่อที่สร้างด้วย AI', 14),
    ('sa-v1-post', 'sa-15', 'กิจกรรมการพูดคุยแลกเปลี่ยนทำให้ฉันตระหนักถึงความสำคัญของการตรวจสอบข้อมูลก่อนเชื่อหรือส่งต่อข้อมูลมากขึ้น', 15)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v2 = src/data/self-assessment-items-v2.json, retired (pre-test: the 13 items without postOnly).
-- Replaces sa-v1 (wording revised, 1 new item); sa-v1 wording is frozen in src/data/self-assessment-items-v1.json
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v2', 13)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v2', 'sa2-01', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 1),
    ('sa-v2', 'sa2-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v2', 'sa2-03', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ โรงพยาบาล หรือ บริษัทมือถือ', 3),
    ('sa-v2', 'sa2-04', 'ฉันไม่ส่งต่อข้อมูลในกลุ่มไลน์ ถ้ายังไม่แน่ใจว่าเป็นความจริง', 4),
    ('sa-v2', 'sa2-05', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันในไลน์ อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 5),
    ('sa-v2', 'sa2-06', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 6),
    ('sa-v2', 'sa2-07', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใด ๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 7),
    ('sa-v2', 'sa2-08', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก เอไอ ได้', 8),
    ('sa-v2', 'sa2-09', 'ฉันรู้ว่า เอไอ สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 9),
    ('sa-v2', 'sa2-10', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 10),
    ('sa-v2', 'sa2-11', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย เอไอ หรือไม่', 11),
    ('sa-v2', 'sa2-12', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 12),
    ('sa-v2', 'sa2-13', 'ถ้าฉันพบว่ามีข้อมูลปลอมหรือกลโกงในกลุ่มไลน์ ฉันจะบอกผู้ดูแลกลุ่มหรือคนในชุมชนให้รู้ด้วย', 13)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v2-post = the post-test (sa-v2's 13 items + postOnly sa2-14…sa2-17)
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v2-post', 17)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v2-post', 'sa2-01', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 1),
    ('sa-v2-post', 'sa2-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v2-post', 'sa2-03', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ โรงพยาบาล หรือ บริษัทมือถือ', 3),
    ('sa-v2-post', 'sa2-04', 'ฉันไม่ส่งต่อข้อมูลในกลุ่มไลน์ ถ้ายังไม่แน่ใจว่าเป็นความจริง', 4),
    ('sa-v2-post', 'sa2-05', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันในไลน์ อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 5),
    ('sa-v2-post', 'sa2-06', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 6),
    ('sa-v2-post', 'sa2-07', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใด ๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 7),
    ('sa-v2-post', 'sa2-08', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก เอไอ ได้', 8),
    ('sa-v2-post', 'sa2-09', 'ฉันรู้ว่า เอไอ สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 9),
    ('sa-v2-post', 'sa2-10', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 10),
    ('sa-v2-post', 'sa2-11', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย เอไอ หรือไม่', 11),
    ('sa-v2-post', 'sa2-12', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 12),
    ('sa-v2-post', 'sa2-13', 'ถ้าฉันพบว่ามีข้อมูลปลอมหรือกลโกงในกลุ่มไลน์ ฉันจะบอกผู้ดูแลกลุ่มหรือคนในชุมชนให้รู้ด้วย', 13),
    ('sa-v2-post', 'sa2-14', 'ละครสั้นช่วยให้ฉันเข้าใจวิธีสังเกตกลโกงออนไลน์ ข่าวปลอม และสื่อที่สร้างด้วย เอไอ', 14),
    ('sa-v2-post', 'sa2-15', 'บทเรียนในเว็บแอปพลิเคชันช่วยเพิ่มความรู้เกี่ยวกับการป้องกันตนเองจากมิจฉาชีพ ข่าวปลอม และสื่อที่สร้างด้วย เอไอ', 15),
    ('sa-v2-post', 'sa2-16', 'กิจกรรมการพูดคุยแลกเปลี่ยนทำให้ฉันตระหนักถึงความสำคัญของการตรวจสอบข้อมูลก่อนเชื่อหรือส่งต่อข้อมูลมากขึ้น', 16),
    ('sa-v2-post', 'sa2-17', 'ฉันคิดว่าแอปพลิเคชันนี้ใช้งานง่าย', 17)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Everything between [elderly_research_v1] markers is also in docs/sql/elderly-research-v1.sql (generated:
-- node scripts/db/migrate-self-assessment.cjs --elderly --print). Regenerate that file after editing here.
-- [elderly_research_v1] begin
-- Seed: item set sa-v3 = src/data/self-assessment-items-v3.json (pre-test: the 13 items without postOnly).
-- Same wording as sa-v2, answered with 3 choices instead of 5: ใช่ = 5, ไม่แน่ใจ = 3, ไม่ใช่ = 1 (US-CF-54).
-- New item ids so that self_assessment_pairs never pairs a 5-point pre-test with a 3-choice post-test.
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v3', 13)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v3', 'sa3-01', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 1),
    ('sa-v3', 'sa3-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v3', 'sa3-03', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ โรงพยาบาล หรือ บริษัทมือถือ', 3),
    ('sa-v3', 'sa3-04', 'ฉันไม่ส่งต่อข้อมูลในกลุ่มไลน์ ถ้ายังไม่แน่ใจว่าเป็นความจริง', 4),
    ('sa-v3', 'sa3-05', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันในไลน์ อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 5),
    ('sa-v3', 'sa3-06', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 6),
    ('sa-v3', 'sa3-07', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใด ๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 7),
    ('sa-v3', 'sa3-08', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก เอไอ ได้', 8),
    ('sa-v3', 'sa3-09', 'ฉันรู้ว่า เอไอ สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 9),
    ('sa-v3', 'sa3-10', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 10),
    ('sa-v3', 'sa3-11', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย เอไอ หรือไม่', 11),
    ('sa-v3', 'sa3-12', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 12),
    ('sa-v3', 'sa3-13', 'ถ้าฉันพบว่ามีข้อมูลปลอมหรือกลโกงในกลุ่มไลน์ ฉันจะบอกผู้ดูแลกลุ่มหรือคนในชุมชนให้รู้ด้วย', 13)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v3-post = the post-test (sa-v3's 13 items + postOnly sa3-14…sa3-17)
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v3-post', 17)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v3-post', 'sa3-01', 'เมื่อมีคนส่งลิงก์มาหรือขอข้อมูลส่วนตัว ฉันจะตรวจสอบก่อนว่าใครเป็นคนส่งมาทุกครั้ง', 1),
    ('sa-v3-post', 'sa3-02', 'เมื่อเห็นข่าวหรือคลิปที่ทำให้รู้สึกโกรธ กลัว หรือตื่นเต้นมาก ฉันจะหยุดคิดก่อนว่าอาจถูกสร้างขึ้นมาเพื่อหลอกให้เชื่อ', 2),
    ('sa-v3-post', 'sa3-03', 'ฉันรู้ว่ามิจฉาชีพมักแอบอ้างเป็นหน่วยงานที่น่าเชื่อถือ เช่น ธนาคาร ตำรวจ โรงพยาบาล หรือ บริษัทมือถือ', 3),
    ('sa-v3-post', 'sa3-04', 'ฉันไม่ส่งต่อข้อมูลในกลุ่มไลน์ ถ้ายังไม่แน่ใจว่าเป็นความจริง', 4),
    ('sa-v3-post', 'sa3-05', 'ฉันรู้ว่าข้อมูลสุขภาพที่แชร์กันในไลน์ อาจไม่ถูกต้องและไม่ควรเชื่อทันที', 5),
    ('sa-v3-post', 'sa3-06', 'ฉันมั่นใจว่าตัวเองจะไม่ถูกหลอกจากมิจฉาชีพ ทางข้อความ โทรศัพท์ หรือออนไลน์', 6),
    ('sa-v3-post', 'sa3-07', 'ฉันมั่นใจว่าจะไม่โอนเงินหรือบอกรหัสข้อมูลส่วนตัวใด ๆ แม้ผู้โทรจะฟังดูน่าเชื่อหรืออ้างว่าเร่งด่วน', 7),
    ('sa-v3-post', 'sa3-08', 'ฉันมั่นใจว่าถึงแม้ภาพหรือวิดีโอจะดูสมจริงมาก ก็อาจถูกสร้างจาก เอไอ ได้', 8),
    ('sa-v3-post', 'sa3-09', 'ฉันรู้ว่า เอไอ สามารถสร้างเสียงของคนที่เราคุ้นเคยได้ เช่น เสียงลูกหลานหรือหมอ', 9),
    ('sa-v3-post', 'sa3-10', 'ถ้าฉันไม่แน่ใจว่าสิ่งที่เห็นออนไลน์เป็นการหลอกลวงหรือของปลอม ฉันจะถามคนที่ไว้ใจได้ก่อน', 10),
    ('sa-v3-post', 'sa3-11', 'ฉันมั่นใจว่าสามารถสังเกตได้ว่าภาพ วิดีโอ หรือข้อความนั้นถูกสร้างโดย เอไอ หรือไม่', 11),
    ('sa-v3-post', 'sa3-12', 'เมื่อเห็นวิดีโอหรือได้ยินเสียงที่อ้างว่าเป็นคนดังหรือผู้เชี่ยวชาญ ฉันจะไม่เชื่อทันทีโดยไม่ตรวจสอบก่อน', 12),
    ('sa-v3-post', 'sa3-13', 'ถ้าฉันพบว่ามีข้อมูลปลอมหรือกลโกงในกลุ่มไลน์ ฉันจะบอกผู้ดูแลกลุ่มหรือคนในชุมชนให้รู้ด้วย', 13),
    ('sa-v3-post', 'sa3-14', 'ละครสั้นช่วยให้ฉันเข้าใจวิธีสังเกตกลโกงออนไลน์ ข่าวปลอม และสื่อที่สร้างด้วย เอไอ', 14),
    ('sa-v3-post', 'sa3-15', 'บทเรียนในเว็บแอปพลิเคชันช่วยเพิ่มความรู้เกี่ยวกับการป้องกันตนเองจากมิจฉาชีพ ข่าวปลอม และสื่อที่สร้างด้วย เอไอ', 15),
    ('sa-v3-post', 'sa3-16', 'กิจกรรมการพูดคุยแลกเปลี่ยนทำให้ฉันตระหนักถึงความสำคัญของการตรวจสอบข้อมูลก่อนเชื่อหรือส่งต่อข้อมูลมากขึ้น', 16),
    ('sa-v3-post', 'sa3-17', 'ฉันคิดว่าแอปพลิเคชันนี้ใช้งานง่าย', 17)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v4 = src/data/self-assessment-items.json (pre-test: the 9 items without postOnly).
-- Shorter wording, same 3 choices as sa-v3 (US-CF-62).
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v4', 9)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v4', 'sa4-01', 'มีคนส่งไลน์มา ฉันจะดูก่อนว่าใครส่ง', 1),
    ('sa-v4', 'sa4-02', 'ฉันรู้ว่ามิจฉาชีพชอบอ้างเป็นธนาคาร ตำรวจ หรือโรงพยาบาล', 2),
    ('sa-v4', 'sa4-03', 'ก่อนส่งต่อข่าวในไลน์ ฉันจะเช็กก่อนว่าจริงไหม', 3),
    ('sa-v4', 'sa4-04', 'ฉันรู้ว่าเรื่องสุขภาพที่ส่งกันในไลน์ อาจไม่จริง', 4),
    ('sa-v4', 'sa4-05', 'ใคร ๆ ก็ถูกมิจฉาชีพหลอกได้ รวมถึงฉันด้วย', 5),
    ('sa-v4', 'sa4-06', 'ถ้าสงสัยว่าถูกหลอก ฉันจะถามคนที่ไว้ใจก่อน', 6),
    ('sa-v4', 'sa4-07', 'มีคนโทรมาเร่งให้โอนเงิน ฉันจะวางสายแล้วเช็กก่อน', 7),
    ('sa-v4', 'sa4-08', 'ฉันรู้ว่าภาพหรือคลิปที่ดูเหมือนจริง อาจทำด้วย เอไอ', 8),
    ('sa-v4', 'sa4-09', 'เห็นคลิปคนดังหรือหมอแนะนำสินค้า ฉันจะเช็กก่อนเชื่อ', 9)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Seed: item set sa-v4-post = the post-test (sa-v4's 9 items + postOnly sa4-10…sa4-13)
INSERT INTO public.self_assessment_item_sets (item_set, item_count) VALUES ('sa-v4-post', 13)
ON CONFLICT (item_set) DO NOTHING;

INSERT INTO public.self_assessment_items (item_set, item_id, text, sort_order)
VALUES
    ('sa-v4-post', 'sa4-01', 'มีคนส่งไลน์มา ฉันจะดูก่อนว่าใครส่ง', 1),
    ('sa-v4-post', 'sa4-02', 'ฉันรู้ว่ามิจฉาชีพชอบอ้างเป็นธนาคาร ตำรวจ หรือโรงพยาบาล', 2),
    ('sa-v4-post', 'sa4-03', 'ก่อนส่งต่อข่าวในไลน์ ฉันจะเช็กก่อนว่าจริงไหม', 3),
    ('sa-v4-post', 'sa4-04', 'ฉันรู้ว่าเรื่องสุขภาพที่ส่งกันในไลน์ อาจไม่จริง', 4),
    ('sa-v4-post', 'sa4-05', 'ใคร ๆ ก็ถูกมิจฉาชีพหลอกได้ รวมถึงฉันด้วย', 5),
    ('sa-v4-post', 'sa4-06', 'ถ้าสงสัยว่าถูกหลอก ฉันจะถามคนที่ไว้ใจก่อน', 6),
    ('sa-v4-post', 'sa4-07', 'มีคนโทรมาเร่งให้โอนเงิน ฉันจะวางสายแล้วเช็กก่อน', 7),
    ('sa-v4-post', 'sa4-08', 'ฉันรู้ว่าภาพหรือคลิปที่ดูเหมือนจริง อาจทำด้วย เอไอ', 8),
    ('sa-v4-post', 'sa4-09', 'เห็นคลิปคนดังหรือหมอแนะนำสินค้า ฉันจะเช็กก่อนเชื่อ', 9),
    ('sa-v4-post', 'sa4-10', 'ดูละครสั้นแล้ว ฉันรู้ทันกลโกงมากขึ้น', 10),
    ('sa-v4-post', 'sa4-11', 'เล่นแอปแล้ว ฉันรู้วิธีป้องกันตัวมากขึ้น', 11),
    ('sa-v4-post', 'sa4-12', 'คุยกับเพื่อน ๆ แล้ว ฉันอยากเช็กข่าวก่อนเชื่อมากขึ้น', 12),
    ('sa-v4-post', 'sa4-13', 'ฉันใช้แอปนี้เองได้', 13)
ON CONFLICT (item_set, item_id) DO NOTHING;

-- Answers from /?code=elderly_research_v1 live in their own two tables (US-CF-63). Same columns, types and rules as
-- self_assessment_submissions / self_assessment_answers, so a query for one works on the other by changing the
-- table name. The question catalogue (self_assessment_item_sets / self_assessment_items) is shared.
-- The existing tables are not altered: their rows stay where they are and count as "research".
CREATE TABLE IF NOT EXISTS public.elderly_self_assessment_submissions (
    submission_uuid UUID PRIMARY KEY,                   -- client crypto.randomUUID(); idempotency key
    session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE RESTRICT,
    phase TEXT NOT NULL CHECK (phase IN ('pre', 'post')),
    item_set TEXT NOT NULL REFERENCES public.self_assessment_item_sets(item_set) ON DELETE RESTRICT,
    started_at TIMESTAMPTZ,                             -- client clock: questions page opened
    submitted_at TIMESTAMPTZ NOT NULL,                  -- client clock: submit pressed
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),     -- server clock
    app_mode TEXT CHECK (app_mode IN ('normal', 'research')),  -- always 'research' in practice
    app_version TEXT,
    is_dev_skip BOOLEAN NOT NULL DEFAULT false,
    source TEXT NOT NULL DEFAULT 'client' CHECK (source IN ('client', 'backfill')),
    source_log_id UUID,
    client_meta JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(client_meta) = 'object'),
    UNIQUE (submission_uuid, item_set),                 -- target of the answers FK below
    CHECK (started_at IS NULL OR started_at <= submitted_at),
    CHECK (source = 'backfill' OR app_mode IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_elderly_sa_submissions_session_phase
    ON public.elderly_self_assessment_submissions(session_id, phase, submitted_at);

CREATE UNIQUE INDEX IF NOT EXISTS uq_elderly_sa_submissions_once_per_phase
    ON public.elderly_self_assessment_submissions(session_id, phase)
    WHERE source = 'client' AND NOT is_dev_skip;

CREATE UNIQUE INDEX IF NOT EXISTS uq_elderly_sa_submissions_source_log
    ON public.elderly_self_assessment_submissions(source_log_id)
    WHERE source_log_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.elderly_self_assessment_answers (
    submission_uuid UUID NOT NULL,
    item_set TEXT NOT NULL,
    item_id TEXT NOT NULL,
    value SMALLINT NOT NULL,                            -- 5 yes, 3 not sure, 1 no
    shown_position SMALLINT NOT NULL CHECK (shown_position >= 1),   -- 1 = first on screen
    PRIMARY KEY (submission_uuid, item_id),
    UNIQUE (submission_uuid, shown_position),
    FOREIGN KEY (submission_uuid, item_set)
        REFERENCES public.elderly_self_assessment_submissions(submission_uuid, item_set) ON DELETE CASCADE,
    FOREIGN KEY (item_set, item_id)
        REFERENCES public.self_assessment_items(item_set, item_id) ON DELETE RESTRICT,
    CHECK (value BETWEEN 1 AND 5)
);

-- Same three analysis views as the research tables
CREATE OR REPLACE VIEW public.elderly_self_assessment_primary
WITH (security_invoker = true) AS
SELECT DISTINCT ON (session_id, phase) *
FROM public.elderly_self_assessment_submissions
WHERE NOT is_dev_skip
ORDER BY session_id, phase, submitted_at, received_at;

CREATE OR REPLACE VIEW public.elderly_self_assessment_scores
WITH (security_invoker = true) AS
SELECT s.submission_uuid, s.session_id, s.phase, s.item_set, s.submitted_at,
       count(a.*)                       AS answered,
       sum(a.value)                     AS total,
       round(avg(a.value), 2)           AS mean,
       count(a.*) = st.item_count       AS is_complete,
       count(DISTINCT a.value) = 1      AS is_straight_line
FROM public.elderly_self_assessment_primary s
JOIN public.self_assessment_item_sets st USING (item_set)
LEFT JOIN public.elderly_self_assessment_answers a USING (submission_uuid)
GROUP BY s.submission_uuid, s.session_id, s.phase, s.item_set, s.submitted_at, st.item_count;

-- post_total covers 13 items and pre_total 9 (sa4-10…sa4-13 rate the programme), so diff is not a learning gain
CREATE OR REPLACE VIEW public.elderly_self_assessment_pairs
WITH (security_invoker = true) AS
SELECT pre.session_id, pre.item_set,
       pre.submission_uuid AS pre_submission, post.submission_uuid AS post_submission,
       pre.total AS pre_total, post.total AS post_total, post.total - pre.total AS diff,
       pre.is_straight_line AS pre_straight_line, post.is_straight_line AS post_straight_line,
       post.item_set AS post_item_set
FROM public.elderly_self_assessment_scores pre
JOIN public.elderly_self_assessment_scores post
  ON post.session_id = pre.session_id AND post.phase = 'post'
 AND NOT EXISTS (
       SELECT 1 FROM public.self_assessment_items pi
       WHERE pi.item_set = pre.item_set
         AND NOT EXISTS (SELECT 1 FROM public.self_assessment_items qi
                         WHERE qi.item_set = post.item_set AND qi.item_id = pi.item_id AND qi.text = pi.text))
WHERE pre.phase = 'pre' AND pre.is_complete AND post.is_complete;

-- [research_v2] begin
-- Answers from /?code=research_v2 (US-CF-69) share research's tables and questions (sa-v2 / sa-v2-post, 1-5 scale);
-- this column tells them apart. NULL = what every row was before it: ?code=research, or normal mode.
ALTER TABLE public.self_assessment_submissions
    ADD COLUMN IF NOT EXISTS research_track TEXT CHECK (research_track IN ('research_v2'));

-- Every track together, with research_track telling them apart (NULL = normal mode). Read these to compare or
-- export them; write only through save_self_assessment_submission().
CREATE OR REPLACE VIEW public.self_assessment_all_submissions
WITH (security_invoker = true) AS
SELECT submission_uuid, session_id, phase, item_set, started_at, submitted_at, received_at, app_mode, app_version,
       is_dev_skip, source, source_log_id, client_meta,
       CASE WHEN app_mode = 'normal' THEN NULL ELSE COALESCE(research_track, 'research') END AS research_track
FROM public.self_assessment_submissions
UNION ALL
SELECT submission_uuid, session_id, phase, item_set, started_at, submitted_at, received_at, app_mode, app_version,
       is_dev_skip, source, source_log_id, client_meta,
       'elderly_research_v1' AS research_track
FROM public.elderly_self_assessment_submissions;

CREATE OR REPLACE VIEW public.self_assessment_all_answers
WITH (security_invoker = true) AS
SELECT submission_uuid, item_set, item_id, value, shown_position FROM public.self_assessment_answers
UNION ALL
SELECT submission_uuid, item_set, item_id, value, shown_position FROM public.elderly_self_assessment_answers;

-- The track of every session, to split game results and events too: join action_logs, lesson_progress or
-- player_info on session_id. Answers decide first (elderly, then research_v2), so renaming a cohort does not move a participant.
CREATE OR REPLACE VIEW public.research_session_tracks
WITH (security_invoker = true) AS
SELECT s.id AS session_id,
       CASE
         WHEN EXISTS (SELECT 1 FROM public.elderly_self_assessment_submissions e WHERE e.session_id = s.id)
           THEN 'elderly_research_v1'
         WHEN s.app_mode = 'research' AND lower(btrim(s.cohort_code)) = 'elderly_research_v1'
           THEN 'elderly_research_v1'
         WHEN EXISTS (SELECT 1 FROM public.self_assessment_submissions v
                      WHERE v.session_id = s.id AND v.research_track = 'research_v2')
           THEN 'research_v2'
         WHEN s.app_mode = 'research' AND lower(btrim(s.cohort_code)) = 'research_v2'
           THEN 'research_v2'
         WHEN s.app_mode = 'research'
              OR EXISTS (SELECT 1 FROM public.self_assessment_submissions r
                         WHERE r.session_id = s.id AND r.app_mode IS DISTINCT FROM 'normal')
           THEN 'research'
       END AS research_track
FROM public.sessions s;
-- [research_v2] end

ALTER TABLE public.elderly_self_assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elderly_self_assessment_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
    public.elderly_self_assessment_submissions, public.elderly_self_assessment_answers,
    public.elderly_self_assessment_primary, public.elderly_self_assessment_scores, public.elderly_self_assessment_pairs,
    public.self_assessment_all_submissions, public.self_assessment_all_answers, public.research_session_tracks
FROM anon, authenticated;
-- [elderly_research_v1] end

-- ============================================================================
-- Supabase API functions (docs/software/13-supabase-api-instead-of-pooler.md)
-- The web server calls these through PostgREST. Apply with scripts/db/migrate-supabase-api.cjs
-- ============================================================================

-- [elderly_research_v1] begin
-- [research_v2] begin
-- req.research_track = 'elderly_research_v1' saves to the elderly tables; anything else (including requests queued
-- by an older app, which have no research_track) saves to the original tables, with research_track kept only for
-- 'research_v2' (NULL means research or normal mode, as in every row from before US-CF-69).
CREATE OR REPLACE FUNCTION public.save_self_assessment_submission(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  started_at timestamptz;
  submitted_at timestamptz;
  client_meta jsonb;
  elderly boolean := COALESCE(req->>'research_track' = 'elderly_research_v1', false);
  already_saved boolean;
  inserted record;
BEGIN
  submitted_at := (req->>'submitted_at')::timestamptz;
  IF req->>'started_at' IS NULL OR (req->>'started_at')::timestamptz > submitted_at THEN
    started_at := NULL;
  ELSE
    started_at := (req->>'started_at')::timestamptz;
  END IF;

  INSERT INTO public.sessions (id, age_range, role, location_consent, created_at)
  VALUES ((req->>'session_id')::uuid, 'unknown', 'elder', false, NOW())
  ON CONFLICT (id) DO NOTHING;

  client_meta := CASE
    WHEN req->'client_meta' IS NULL OR jsonb_typeof(req->'client_meta') = 'null' THEN '{}'::jsonb
    ELSE req->'client_meta'
  END;

  IF elderly THEN
    INSERT INTO public.elderly_self_assessment_submissions (
      submission_uuid, session_id, phase, item_set, started_at, submitted_at,
      app_mode, app_version, is_dev_skip, source, client_meta
    ) VALUES (
      (req->>'submission_uuid')::uuid,
      (req->>'session_id')::uuid,
      req->>'phase',
      req->>'item_set',
      started_at,
      submitted_at,
      NULLIF(req->>'app_mode', ''),
      NULLIF(req->>'app_version', ''),
      COALESCE((req->>'is_dev_skip')::boolean, false),
      'client',
      client_meta
    )
    ON CONFLICT DO NOTHING
    RETURNING * INTO inserted;
  ELSE
    INSERT INTO public.self_assessment_submissions (
      submission_uuid, session_id, phase, item_set, started_at, submitted_at,
      app_mode, app_version, is_dev_skip, source, client_meta, research_track
    ) VALUES (
      (req->>'submission_uuid')::uuid,
      (req->>'session_id')::uuid,
      req->>'phase',
      req->>'item_set',
      started_at,
      submitted_at,
      NULLIF(req->>'app_mode', ''),
      NULLIF(req->>'app_version', ''),
      COALESCE((req->>'is_dev_skip')::boolean, false),
      'client',
      client_meta,
      CASE WHEN req->>'research_track' = 'research_v2' THEN 'research_v2' END
    )
    ON CONFLICT DO NOTHING
    RETURNING * INTO inserted;
  END IF;

  IF inserted.submission_uuid IS NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.self_assessment_all_submissions AS existing
      WHERE existing.submission_uuid = (req->>'submission_uuid')::uuid
    ) INTO already_saved;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'reason', CASE WHEN already_saved THEN 'same_submission' ELSE 'phase_already_done' END
    );
  END IF;

  IF elderly THEN
    INSERT INTO public.elderly_self_assessment_answers (submission_uuid, item_set, item_id, value, shown_position)
    SELECT
      inserted.submission_uuid,
      inserted.item_set,
      item.item_id,
      (req->'answers'->>item.item_id)::smallint,
      item.pos::smallint
    FROM jsonb_array_elements_text(req->'item_order') WITH ORDINALITY AS item(item_id, pos);
  ELSE
    INSERT INTO public.self_assessment_answers (submission_uuid, item_set, item_id, value, shown_position)
    SELECT
      inserted.submission_uuid,
      inserted.item_set,
      item.item_id,
      (req->'answers'->>item.item_id)::smallint,
      item.pos::smallint
    FROM jsonb_array_elements_text(req->'item_order') WITH ORDINALITY AS item(item_id, pos);
  END IF;

  RETURN jsonb_build_object(
    'status', 'created',
    'submission', jsonb_build_object(
      'submission_uuid', inserted.submission_uuid,
      'phase', inserted.phase,
      'received_at', inserted.received_at
    )
  );
END;
$fn$;
-- [research_v2] end
-- [elderly_research_v1] end

CREATE OR REPLACE FUNCTION public.upsert_lesson_progress(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  saved public.lesson_progress%ROWTYPE;
BEGIN
  INSERT INTO public.lesson_progress (session_id, lesson_id, video_completed_at, game_completed_at)
  VALUES (
    (req->>'session_id')::uuid,
    req->>'lesson_id',
    NULLIF(req->>'video_completed_at', '')::timestamptz,
    NULLIF(req->>'game_completed_at', '')::timestamptz
  )
  ON CONFLICT (session_id, lesson_id) DO UPDATE SET
    video_completed_at = COALESCE(EXCLUDED.video_completed_at, lesson_progress.video_completed_at),
    game_completed_at = COALESCE(EXCLUDED.game_completed_at, lesson_progress.game_completed_at)
  RETURNING * INTO saved;

  RETURN to_jsonb(saved);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_leaderboard(req jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH ranked AS (
    SELECT
      id,
      player_uuid,
      name,
      score,
      created_at,
      DENSE_RANK() OVER (ORDER BY score DESC)::integer AS rank
    FROM public.player_info
    WHERE gid = req->>'gid'
      AND score IS NOT NULL
  ),
  entries AS (
    SELECT
      id,
      rank,
      name,
      score,
      created_at,
      CASE
        WHEN NULLIF(req->>'player_uuid', '') IS NULL THEN false
        ELSE player_uuid = (req->>'player_uuid')::uuid
      END AS is_current_player
    FROM ranked
    ORDER BY score DESC, created_at ASC
    LIMIT (req->>'limit')::integer
  )
  SELECT jsonb_build_object(
    'entries', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', id,
          'rank', rank,
          'name', name,
          'score', score,
          'created_at', created_at,
          'is_current_player', is_current_player
        )
        ORDER BY score DESC, created_at ASC
      )
      FROM entries
    ), '[]'::jsonb),
    'currentPlayer', (
      SELECT jsonb_build_object(
        'id', id,
        'rank', rank,
        'name', name,
        'score', score,
        'created_at', created_at,
        'is_current_player', true
      )
      FROM ranked
      WHERE NULLIF(req->>'player_uuid', '') IS NOT NULL
        AND player_uuid = (req->>'player_uuid')::uuid
      ORDER BY score DESC, created_at ASC
      LIMIT 1
    )
  );
$fn$;

-- Argument is `req`, not `payload`: this table already has a payload column, and a SQL
-- function would read that column instead of the argument.
CREATE OR REPLACE FUNCTION public.get_action_log_analytics(req jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH filtered AS (
    SELECT event_name, page_url, created_at
    FROM public.action_logs
    WHERE (NULLIF(req->>'from', '') IS NULL OR created_at >= (req->>'from')::timestamptz)
      AND (NULLIF(req->>'to', '') IS NULL OR created_at <= (req->>'to')::timestamptz)
      AND (NULLIF(req->>'eventName', '') IS NULL OR event_name = req->>'eventName')
      AND (
        NULLIF(req->>'sessionId', '') IS NULL
        OR session_id = (req->>'sessionId')::uuid
      )
  )
  SELECT jsonb_build_object(
    'totalEvents', (SELECT count(*)::int FROM filtered),
    'byEventName', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('event_name', event_name, 'count', count) ORDER BY count DESC)
      FROM (SELECT event_name, count(*)::int AS count FROM filtered GROUP BY event_name) AS grouped
    ), '[]'::jsonb),
    'byPageUrl', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('page_url', page_url, 'count', count) ORDER BY count DESC)
      FROM (SELECT page_url, count(*)::int AS count FROM filtered GROUP BY page_url) AS grouped
    ), '[]'::jsonb),
    'byDay', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('day', day, 'count', count) ORDER BY day)
      FROM (
        SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*)::int AS count
        FROM filtered
        GROUP BY 1
      ) AS grouped
    ), '[]'::jsonb)
  );
$fn$;

-- [elderly_research_v1] begin
CREATE OR REPLACE FUNCTION public.get_self_assessment_status(req jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT jsonb_build_object(
    'pre', EXISTS (
      SELECT 1 FROM public.self_assessment_all_submissions
      WHERE session_id = (req->>'session_id')::uuid AND phase = 'pre' AND NOT is_dev_skip
    ),
    'post', EXISTS (
      SELECT 1 FROM public.self_assessment_all_submissions
      WHERE session_id = (req->>'session_id')::uuid AND phase = 'post' AND NOT is_dev_skip
    )
  );
$fn$;
-- [elderly_research_v1] end

CREATE OR REPLACE FUNCTION public.export_page_meta(req jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  session_count int;
  event_count int;
  has_self_assessment boolean;
  has_leaderboard_session boolean;
  leaderboard_without_session int;
BEGIN
  has_self_assessment := to_regclass('public.self_assessment_submissions') IS NOT NULL;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'player_info' AND column_name = 'session_id'
  ) INTO has_leaderboard_session;

  SELECT count(*)::int INTO session_count FROM (
    SELECT session_id FROM (
      SELECT id AS session_id FROM public.sessions
      UNION ALL
      SELECT session_id FROM public.action_logs WHERE session_id IS NOT NULL
    ) AS seen
    GROUP BY session_id
  ) AS base;

  SELECT count(*)::int INTO event_count FROM public.action_logs;

  IF has_leaderboard_session THEN
    SELECT count(*)::int INTO leaderboard_without_session FROM public.player_info WHERE session_id IS NULL;
  ELSE
    leaderboard_without_session := NULL;
  END IF;

  RETURN jsonb_build_object(
    'hasSelfAssessment', has_self_assessment,
    'hasLeaderboardSessionColumn', has_leaderboard_session,
    'sessionCount', session_count,
    'eventCount', event_count,
    'leaderboardWithoutSession', leaderboard_without_session
  );
END;
$fn$;

DO $grant$
DECLARE
  fn text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
  FOREACH fn IN ARRAY ARRAY[
    'save_self_assessment_submission(jsonb)',
    'upsert_lesson_progress(jsonb)',
    'get_leaderboard(jsonb)',
    'get_action_log_analytics(jsonb)',
    'get_self_assessment_status(jsonb)',
    'export_page_meta(jsonb)'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', fn);
  END LOOP;
END
$grant$;

NOTIFY pgrst, 'reload schema';
