-- elderly_research_v1 on an existing database (US-CF-63, US-CF-62). Paste all of it into the Supabase SQL editor and run it
-- once, BEFORE deploying the app version that sends elderly_research_v1 answers. Running it again changes nothing.
--
-- Adds: tables elderly_self_assessment_submissions and elderly_self_assessment_answers (same columns as
--       self_assessment_submissions / self_assessment_answers), their views, two combined views, and question sets sa-v3, sa-v4.
-- Replaces: functions save_self_assessment_submission and get_self_assessment_status (the running 0.32.5 app keeps working).
-- Does not alter, move or delete anything in the existing tables.
-- Needs: the self_assessment_* tables already there (any database that 0.32.5 runs on).
--
-- No BEGIN/COMMIT here: the SQL editor runs the whole text as one transaction, and camt-portainer.cjs schema adds its own.
-- Generated from docs/supabase-schema.sql, do not edit by hand:
--   node scripts/db/migrate-self-assessment.cjs --elderly --print > docs/sql/elderly-research-v1.sql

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

ALTER TABLE public.elderly_self_assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elderly_self_assessment_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
    public.elderly_self_assessment_submissions, public.elderly_self_assessment_answers,
    public.elderly_self_assessment_primary, public.elderly_self_assessment_scores, public.elderly_self_assessment_pairs,
    public.self_assessment_all_submissions, public.self_assessment_all_answers, public.research_session_tracks
FROM anon, authenticated;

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

-- Only the web server (service role) may call the functions
REVOKE ALL ON FUNCTION public.save_self_assessment_submission(jsonb), public.get_self_assessment_status(jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_self_assessment_submission(jsonb), public.get_self_assessment_status(jsonb)
    TO service_role;

NOTIFY pgrst, 'reload schema';

-- Check: expect 9, 13, 0 the first time (the last number grows as people answer)
SELECT (SELECT count(*) FROM public.self_assessment_items WHERE item_set = 'sa-v4')      AS pre_questions,
       (SELECT count(*) FROM public.self_assessment_items WHERE item_set = 'sa-v4-post') AS post_questions,
       (SELECT count(*) FROM public.elderly_self_assessment_submissions)                 AS elderly_submissions;
