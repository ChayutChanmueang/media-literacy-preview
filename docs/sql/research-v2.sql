-- research_v2 on an existing database (US-CF-69). Paste all of it into the Supabase SQL editor and run it
-- once, BEFORE deploying the app version that has /?code=research_v2. Running it again changes nothing.
--
-- Adds: column self_assessment_submissions.research_track ('research_v2' or NULL; every existing row stays NULL).
-- Replaces: views self_assessment_all_submissions and research_session_tracks (they now also report research_v2),
--           function save_self_assessment_submission (the running app keeps working: it never sends research_v2).
-- Does not move or delete anything. research_v2 uses research's questions sa-v2 / sa-v2-post, already there.
-- Needs: elderly_research_v1 applied first (docs/sql/elderly-research-v1.sql).
--
-- No BEGIN/COMMIT here: the SQL editor runs the whole text as one transaction, and camt-portainer.cjs schema adds its own.
-- Generated from docs/supabase-schema.sql, do not edit by hand:
--   node scripts/db/migrate-self-assessment.cjs --research-v2 --print > docs/sql/research-v2.sql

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

-- Only the web server (service role) may call the function
REVOKE ALL ON FUNCTION public.save_self_assessment_submission(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_self_assessment_submission(jsonb) TO service_role;
REVOKE ALL ON TABLE public.self_assessment_all_submissions, public.research_session_tracks FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Check: expect 1, 0 the first time (the last number grows as people answer)
SELECT (SELECT count(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'self_assessment_submissions' AND column_name = 'research_track') AS has_column,
       (SELECT count(*) FROM public.self_assessment_submissions WHERE research_track = 'research_v2')         AS research_v2_submissions;
