-- Admin data tools: browse, fixed edits with undo, and bundle import (docs/software/16).
-- Apply after docs/supabase-schema.sql. Safe to run again. No BEGIN/COMMIT in this file:
-- `camt-portainer.cjs schema` wraps it in one transaction.
-- Every function takes `req jsonb` and is callable only by service_role (the web server).

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor TEXT NOT NULL,
    action TEXT NOT NULL,                               -- set_cohort | edit_session | rename_player | undo | import | key_create | key_revoke
    reason TEXT NOT NULL DEFAULT '',
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    changes JSONB NOT NULL DEFAULT '[]'::jsonb,         -- [{table, id, before, after}]
    undone_at TIMESTAMPTZ,
    undone_by TEXT
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON public.admin_audit_log(created_at DESC);

-- Uploaded import rows wait here until the whole bundle is checked or committed in one transaction.
CREATE TABLE IF NOT EXISTS public.admin_import_chunks (
    import_id UUID NOT NULL,
    table_name TEXT NOT NULL,
    seq INTEGER NOT NULL,
    rows JSONB NOT NULL CHECK (jsonb_typeof(rows) = 'array'),
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (import_id, table_name, seq)
);

-- API keys for scripts (docs/software/17). Only the SHA-256 of a key is stored.
CREATE TABLE IF NOT EXISTS public.admin_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    scope TEXT NOT NULL CHECK (scope IN ('read', 'write')),
    key_hash TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    revoked_by TEXT,
    -- every key expires; one that can change data expires sooner
    CHECK (expires_at <= created_at + CASE scope WHEN 'write' THEN INTERVAL '30 days' ELSE INTERVAL '90 days' END)
);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_import_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_api_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_audit_log, public.admin_import_chunks, public.admin_api_keys FROM PUBLIC, anon, authenticated;

-- Importable tables, parents before children, with the key that proves a row arrived.
-- To reuse these tools in another project, this list is the part to change.
CREATE OR REPLACE FUNCTION public.admin_import_tables()
RETURNS TABLE (ord int, table_name text, key_columns text[])
LANGUAGE sql IMMUTABLE
AS $fn$
  VALUES
    (1, 'game_id', ARRAY['gid']),
    (2, 'sessions', ARRAY['id']),
    (3, 'player_info', ARRAY['id']),
    (4, 'page_views', ARRAY['id']),
    (5, 'action_logs', ARRAY['id']),
    (6, 'lesson_progress', ARRAY['session_id', 'lesson_id']),
    (7, 'quiz_attempts', ARRAY['id']),
    (8, 'quiz_answers', ARRAY['id']),
    (9, 'self_assessment_submissions', ARRAY['submission_uuid']),
    (10, 'self_assessment_answers', ARRAY['submission_uuid', 'item_id']),
    (11, 'elderly_self_assessment_submissions', ARRAY['submission_uuid']),
    (12, 'elderly_self_assessment_answers', ARRAY['submission_uuid', 'item_id'])
$fn$;

-- ---------------------------------------------------------------------------
-- Read
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_overview(req jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  WITH sa AS (
    SELECT session_id, bool_or(phase = 'pre') AS pre, bool_or(phase = 'post') AS post
    FROM public.self_assessment_all_submissions WHERE NOT is_dev_skip GROUP BY session_id
  ),
  cohorts AS (
    SELECT s.cohort_code,
           count(*)::int AS sessions,
           count(*) FILTER (WHERE s.age_range <> 'unknown')::int AS registered,
           count(*) FILTER (WHERE sa.pre)::int AS pre,
           count(*) FILTER (WHERE sa.post)::int AS post,
           min(s.created_at) AS first_at,
           max(s.created_at) AS last_at
    FROM public.sessions s LEFT JOIN sa ON sa.session_id = s.id
    GROUP BY s.cohort_code
  )
  SELECT jsonb_build_object(
    'cohorts', COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.last_at DESC) FROM cohorts c), '[]'::jsonb)
  );
$fn$;

-- req: { id_prefix?, cohort?: string | null (key present = filter, null = no cohort), from?, to?, limit, offset }
CREATE OR REPLACE FUNCTION public.admin_search_sessions(req jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  WITH matched AS (
    SELECT s.id, s.created_at, s.age_range, s.role, s.selected_district, s.selected_sub_district,
           s.app_mode, s.cohort_code
    FROM public.sessions s
    WHERE (NULLIF(req->>'id_prefix', '') IS NULL OR starts_with(s.id::text, lower(req->>'id_prefix')))
      AND (NOT req ? 'cohort' OR s.cohort_code IS NOT DISTINCT FROM (req->>'cohort'))
      AND (NULLIF(req->>'from', '') IS NULL OR s.created_at >= (req->>'from')::timestamptz)
      AND (NULLIF(req->>'to', '') IS NULL OR s.created_at < (req->>'to')::timestamptz)
  ),
  page AS (
    SELECT * FROM matched
    ORDER BY created_at DESC, id
    LIMIT LEAST(COALESCE((req->>'limit')::int, 50), 500)
    OFFSET COALESCE((req->>'offset')::int, 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*)::int FROM matched),
    'rows', COALESCE((
      SELECT jsonb_agg(
        to_jsonb(p) || jsonb_build_object(
          'has_pre', EXISTS (SELECT 1 FROM public.self_assessment_all_submissions a
                             WHERE a.session_id = p.id AND a.phase = 'pre' AND NOT a.is_dev_skip),
          'has_post', EXISTS (SELECT 1 FROM public.self_assessment_all_submissions a
                              WHERE a.session_id = p.id AND a.phase = 'post' AND NOT a.is_dev_skip)
        )
        ORDER BY p.created_at DESC, p.id
      ) FROM page p
    ), '[]'::jsonb)
  );
$fn$;

CREATE OR REPLACE FUNCTION public.admin_get_session(req jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  WITH sid AS (SELECT (req->>'session_id')::uuid AS id)
  SELECT jsonb_build_object(
    'session', (SELECT to_jsonb(s) - 'gps_latitude' - 'gps_longitude' FROM public.sessions s, sid WHERE s.id = sid.id),
    'submissions', COALESCE((
      SELECT jsonb_agg(x ORDER BY x.submitted_at) FROM (
        SELECT b.phase, b.item_set, b.research_track, b.submitted_at, b.is_dev_skip,
               count(a.item_id)::int AS answered, round(avg(a.value), 2) AS mean
        FROM public.self_assessment_all_submissions b
        LEFT JOIN public.self_assessment_all_answers a USING (submission_uuid)
        WHERE b.session_id = (SELECT id FROM sid)
        GROUP BY b.submission_uuid, b.phase, b.item_set, b.research_track, b.submitted_at, b.is_dev_skip
      ) x
    ), '[]'::jsonb),
    'lessons', COALESCE((
      SELECT jsonb_agg(to_jsonb(l) - 'session_id' ORDER BY l.lesson_id)
      FROM public.lesson_progress l WHERE l.session_id = (SELECT id FROM sid)
    ), '[]'::jsonb),
    'players', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'gid', p.gid, 'name', p.name, 'score', p.score, 'created_at', p.created_at) ORDER BY p.created_at)
      FROM public.player_info p WHERE p.session_id = (SELECT id FROM sid)
    ), '[]'::jsonb),
    'event_count', (SELECT count(*)::int FROM public.action_logs g WHERE g.session_id = (SELECT id FROM sid)),
    'recent_events', COALESCE((
      SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC) FROM (
        SELECT event_name, page_url, created_at FROM public.action_logs
        WHERE session_id = (SELECT id FROM sid) ORDER BY created_at DESC LIMIT 30
      ) e
    ), '[]'::jsonb)
  );
$fn$;

CREATE OR REPLACE FUNCTION public.admin_list_players(req jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT jsonb_build_object('rows', COALESCE((
    SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC) FROM (
      SELECT id, gid, name, score, session_id, created_at FROM public.player_info
      WHERE NULLIF(req->>'name', '') IS NULL OR strpos(lower(name), lower(req->>'name')) > 0
      ORDER BY created_at DESC
      LIMIT LEAST(COALESCE((req->>'limit')::int, 50), 500)
    ) p
  ), '[]'::jsonb));
$fn$;

CREATE OR REPLACE FUNCTION public.admin_history(req jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT jsonb_build_object('rows', COALESCE((
    SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC) FROM (
      SELECT id, created_at, actor, action, reason, detail, jsonb_array_length(changes) AS changed, undone_at, undone_by
      FROM public.admin_audit_log ORDER BY created_at DESC LIMIT 50
    ) h
  ), '[]'::jsonb));
$fn$;

-- ---------------------------------------------------------------------------
-- Fixed edits. No delete, no free-form column editing.
-- ---------------------------------------------------------------------------

-- Writes the editable columns of one row. Keys absent from `vals` keep their current value.
CREATE OR REPLACE FUNCTION public.admin_write_row(p_table text, p_id uuid, vals jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF p_table = 'sessions' THEN
    UPDATE public.sessions s SET
      cohort_code = r.cohort_code,
      age_range = r.age_range,
      selected_district = r.selected_district,
      selected_sub_district = r.selected_sub_district
    FROM (
      SELECT (jsonb_populate_record(x, vals)).* FROM public.sessions x WHERE x.id = p_id
    ) r
    WHERE s.id = p_id;
  ELSIF p_table = 'player_info' THEN
    UPDATE public.player_info SET name = COALESCE(vals->>'name', name) WHERE id = p_id;
  ELSE
    RAISE EXCEPTION 'table % is not editable', p_table;
  END IF;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.admin_read_row(p_table text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  found_row jsonb;
BEGIN
  IF p_table = 'sessions' THEN
    SELECT to_jsonb(s) INTO found_row FROM public.sessions s WHERE s.id = p_id FOR UPDATE;
  ELSIF p_table = 'player_info' THEN
    SELECT to_jsonb(p) INTO found_row FROM public.player_info p WHERE p.id = p_id FOR UPDATE;
  END IF;
  RETURN found_row;
END;
$fn$;

-- req: { actor, reason, kind, ids: uuid[], values: {...} }
CREATE OR REPLACE FUNCTION public.admin_apply_edit(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  kind text := req->>'kind';
  target_table text;
  allowed text[];
  vals jsonb := req->'values';
  row_id uuid;
  current_row jsonb;
  before_vals jsonb;
  changes jsonb := '[]'::jsonb;
  missing int := 0;
  audit uuid;
BEGIN
  IF kind = 'set_cohort' THEN
    target_table := 'sessions'; allowed := ARRAY['cohort_code'];
  ELSIF kind = 'edit_session' THEN
    target_table := 'sessions'; allowed := ARRAY['age_range', 'selected_district', 'selected_sub_district'];
  ELSIF kind = 'rename_player' THEN
    target_table := 'player_info'; allowed := ARRAY['name'];
  ELSE
    RAISE EXCEPTION 'unknown edit kind %', kind;
  END IF;
  IF COALESCE(trim(req->>'actor'), '') = '' OR COALESCE(trim(req->>'reason'), '') = '' THEN
    RAISE EXCEPTION 'actor and reason are required';
  END IF;
  IF vals IS NULL OR vals = '{}'::jsonb OR EXISTS (SELECT 1 FROM jsonb_object_keys(vals) k WHERE k <> ALL (allowed)) THEN
    RAISE EXCEPTION 'values must only contain: %', array_to_string(allowed, ', ');
  END IF;

  -- Sorted so two admins editing overlapping rows cannot deadlock.
  FOR row_id IN SELECT DISTINCT e::uuid FROM jsonb_array_elements_text(req->'ids') e ORDER BY 1 LOOP
    current_row := public.admin_read_row(target_table, row_id);
    IF current_row IS NULL THEN
      missing := missing + 1;
      CONTINUE;
    END IF;
    SELECT jsonb_object_agg(k, current_row->k) INTO before_vals FROM jsonb_object_keys(vals) k;
    IF before_vals = vals THEN CONTINUE; END IF;
    PERFORM public.admin_write_row(target_table, row_id, vals);
    changes := changes || jsonb_build_object('table', target_table, 'id', row_id, 'before', before_vals, 'after', vals);
  END LOOP;

  IF jsonb_array_length(changes) = 0 THEN
    RETURN jsonb_build_object('status', 'no_change', 'changed', 0, 'missing', missing);
  END IF;
  INSERT INTO public.admin_audit_log (actor, action, reason, detail, changes)
  VALUES (req->>'actor', kind, trim(req->>'reason'), jsonb_build_object('values', vals), changes)
  RETURNING id INTO audit;
  RETURN jsonb_build_object('status', 'ok', 'audit_id', audit, 'changed', jsonb_array_length(changes), 'missing', missing);
END;
$fn$;

-- req: { actor, audit_id }. All or nothing: refuses if any row changed since the edit.
CREATE OR REPLACE FUNCTION public.admin_undo_edit(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  entry public.admin_audit_log%ROWTYPE;
  change jsonb;
  current_row jsonb;
  conflicts int := 0;
BEGIN
  IF COALESCE(trim(req->>'actor'), '') = '' THEN RAISE EXCEPTION 'actor is required'; END IF;
  SELECT * INTO entry FROM public.admin_audit_log WHERE id = (req->>'audit_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF entry.undone_at IS NOT NULL THEN RETURN jsonb_build_object('status', 'already_undone'); END IF;
  IF entry.action IN ('import', 'undo', 'key_create', 'key_revoke') THEN RETURN jsonb_build_object('status', 'not_undoable'); END IF;

  FOR change IN SELECT c FROM jsonb_array_elements(entry.changes) c ORDER BY c->>'id' LOOP
    current_row := public.admin_read_row(change->>'table', (change->>'id')::uuid);
    IF current_row IS NULL
       OR EXISTS (SELECT 1 FROM jsonb_each(change->'after') a WHERE current_row->a.key IS DISTINCT FROM a.value) THEN
      conflicts := conflicts + 1;
    END IF;
  END LOOP;
  IF conflicts > 0 THEN RETURN jsonb_build_object('status', 'conflict', 'conflicts', conflicts); END IF;

  FOR change IN SELECT c FROM jsonb_array_elements(entry.changes) c LOOP
    PERFORM public.admin_write_row(change->>'table', (change->>'id')::uuid, change->'before');
  END LOOP;
  UPDATE public.admin_audit_log SET undone_at = NOW(), undone_by = req->>'actor' WHERE id = entry.id;
  INSERT INTO public.admin_audit_log (actor, action, reason, detail)
  VALUES (req->>'actor', 'undo', '', jsonb_build_object('undid', entry.id));
  RETURN jsonb_build_object('status', 'ok', 'changed', jsonb_array_length(entry.changes));
END;
$fn$;

-- ---------------------------------------------------------------------------
-- API keys. The web server makes the key and sends only its hash here.
-- ---------------------------------------------------------------------------

-- req: { actor, name, scope: read | write, days, key_hash }
CREATE OR REPLACE FUNCTION public.admin_api_key_create(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_id uuid;
  v_expires timestamptz;
BEGIN
  IF COALESCE(trim(req->>'actor'), '') = '' OR COALESCE(trim(req->>'name'), '') = '' OR COALESCE(req->>'key_hash', '') = '' THEN
    RAISE EXCEPTION 'actor, name and key_hash are required';
  END IF;
  INSERT INTO public.admin_api_keys (name, scope, key_hash, created_by, expires_at)
  VALUES (trim(req->>'name'), req->>'scope', req->>'key_hash', req->>'actor', NOW() + make_interval(days => (req->>'days')::int))
  RETURNING id, expires_at INTO v_id, v_expires;
  INSERT INTO public.admin_audit_log (actor, action, reason, detail)
  VALUES (req->>'actor', 'key_create', trim(req->>'name'),
          jsonb_build_object('key_id', v_id, 'scope', req->>'scope', 'expires_at', v_expires));
  RETURN jsonb_build_object('status', 'ok', 'id', v_id, 'expires_at', v_expires);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.admin_api_key_list(req jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT jsonb_build_object('rows', COALESCE((
    SELECT jsonb_agg(to_jsonb(k) ORDER BY k.created_at DESC) FROM (
      SELECT id, name, scope, created_by, created_at, expires_at, last_used_at, revoked_at, revoked_by,
             expires_at <= NOW() AS expired
      FROM public.admin_api_keys ORDER BY created_at DESC LIMIT 100
    ) k
  ), '[]'::jsonb));
$fn$;

-- req: { actor, id }
CREATE OR REPLACE FUNCTION public.admin_api_key_revoke(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_key public.admin_api_keys%ROWTYPE;
BEGIN
  IF COALESCE(trim(req->>'actor'), '') = '' THEN RAISE EXCEPTION 'actor is required'; END IF;
  SELECT * INTO v_key FROM public.admin_api_keys WHERE id = (req->>'id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF v_key.revoked_at IS NOT NULL THEN RETURN jsonb_build_object('status', 'already_revoked'); END IF;
  UPDATE public.admin_api_keys SET revoked_at = NOW(), revoked_by = req->>'actor' WHERE id = v_key.id;
  INSERT INTO public.admin_audit_log (actor, action, reason, detail)
  VALUES (req->>'actor', 'key_revoke', v_key.name, jsonb_build_object('key_id', v_key.id));
  RETURN jsonb_build_object('status', 'ok');
END;
$fn$;

-- req: { key_hash }. Answers who the key belongs to, or 'invalid' (unknown, revoked and expired look the same).
CREATE OR REPLACE FUNCTION public.admin_api_key_check(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_key public.admin_api_keys%ROWTYPE;
BEGIN
  SELECT * INTO v_key FROM public.admin_api_keys
  WHERE key_hash = req->>'key_hash' AND revoked_at IS NULL AND expires_at > NOW();
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  -- once a minute is enough to see that a key is in use
  UPDATE public.admin_api_keys SET last_used_at = NOW()
  WHERE id = v_key.id AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '1 minute');
  RETURN jsonb_build_object('status', 'ok', 'name', v_key.name, 'scope', v_key.scope, 'created_by', v_key.created_by);
END;
$fn$;

-- ---------------------------------------------------------------------------
-- Import: stage chunks, then check (dry run) or commit the whole bundle at once.
-- ---------------------------------------------------------------------------

-- req: { actor, import_id, table, seq, rows: [...] }. Sending the same chunk again replaces it.
CREATE OR REPLACE FUNCTION public.admin_import_stage(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_import_tables() t WHERE t.table_name = req->>'table') THEN
    RAISE EXCEPTION 'table % cannot be imported', req->>'table';
  END IF;
  -- Abandoned uploads hold participant data; do not keep them.
  DELETE FROM public.admin_import_chunks WHERE created_at < NOW() - INTERVAL '1 day';
  INSERT INTO public.admin_import_chunks (import_id, table_name, seq, rows, created_by)
  VALUES ((req->>'import_id')::uuid, req->>'table', (req->>'seq')::int, req->'rows', req->>'actor')
  ON CONFLICT (import_id, table_name, seq) DO UPDATE SET rows = EXCLUDED.rows, created_at = NOW();
  RETURN jsonb_build_object('status', 'ok', 'rows', jsonb_array_length(req->'rows'));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.admin_import_discard(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  DELETE FROM public.admin_import_chunks WHERE import_id = (req->>'import_id')::uuid;
  RETURN jsonb_build_object('status', 'ok');
END;
$fn$;

-- req: { actor, import_id, commit: bool, reason, manifest: { source?, exclude_cohort?, tables: {name: {rows, columns}}, seed: {name: {rows}} } }
-- Never updates or deletes existing rows (ON CONFLICT DO NOTHING). A dry run does the real inserts, then rolls them back.
CREATE OR REPLACE FUNCTION public.admin_import_run(req jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_import uuid := (req->>'import_id')::uuid;
  manifest jsonb := req->'manifest';
  do_commit boolean := COALESCE((req->>'commit')::boolean, false);
  t record;
  seed_name text;
  cols text[];
  col_list text;
  row_list text;
  key_match text;
  expected int;
  staged int;
  inserted int;
  present int;
  differs boolean;
  report jsonb := '[]'::jsonb;
  current_table text;
BEGIN
  IF COALESCE(trim(req->>'actor'), '') = '' THEN RAISE EXCEPTION 'actor is required'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(manifest->'tables') k
    WHERE NOT EXISTS (SELECT 1 FROM public.admin_import_tables() i WHERE i.table_name = k)
  ) THEN
    RETURN jsonb_build_object('status', 'failed', 'message', 'the manifest lists a table that cannot be imported');
  END IF;

  -- 1) every row in the manifest was uploaded, and the target has every column
  FOR t IN SELECT * FROM public.admin_import_tables() ORDER BY ord LOOP
    expected := COALESCE((manifest->'tables'->t.table_name->>'rows')::int, 0);
    SELECT COALESCE(sum(jsonb_array_length(c.rows)), 0)::int INTO staged
    FROM public.admin_import_chunks c WHERE c.import_id = v_import AND c.table_name = t.table_name;
    IF staged <> expected THEN
      RETURN jsonb_build_object('status', 'failed',
        'message', format('%s: uploaded %s rows, manifest says %s', t.table_name, staged, expected));
    END IF;
    IF expected > 0 THEN
      SELECT array_agg(col) INTO cols
      FROM jsonb_array_elements_text(manifest->'tables'->t.table_name->'columns') col
      WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.columns i
        WHERE i.table_schema = 'public' AND i.table_name = t.table_name AND i.column_name = col
      );
      IF cols IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'failed',
          'message', format('%s: this database lacks columns %s', t.table_name, array_to_string(cols, ', ')));
      END IF;
    END IF;
  END LOOP;

  -- 2) reference data must be identical, otherwise answers would point at different questions
  FOR seed_name IN
    SELECT s FROM unnest(ARRAY['self_assessment_item_sets', 'self_assessment_items', 'quiz_questions', 'quiz_options']) s
    WHERE manifest->'seed' ? s
      AND (s NOT LIKE 'quiz\_%' OR COALESCE((manifest->'tables'->'quiz_answers'->>'rows')::int, 0) > 0)
  LOOP
    EXECUTE format(
      'WITH e AS (SELECT x FROM jsonb_array_elements($1) x),
            a AS (SELECT to_jsonb(r) - ''created_at'' - ''updated_at'' AS x FROM public.%I r)
       SELECT EXISTS (SELECT x FROM e EXCEPT SELECT x FROM a) OR EXISTS (SELECT x FROM a EXCEPT SELECT x FROM e)',
      seed_name
    ) INTO differs USING manifest->'seed'->seed_name->'rows';
    IF differs THEN
      RETURN jsonb_build_object('status', 'failed',
        'message', format('reference table %s differs between the export and this database', seed_name));
    END IF;
  END LOOP;

  -- 3) insert everything inside one sub-transaction
  BEGIN
    FOR t IN SELECT * FROM public.admin_import_tables() ORDER BY ord LOOP
      expected := COALESCE((manifest->'tables'->t.table_name->>'rows')::int, 0);
      IF expected = 0 THEN CONTINUE; END IF;
      current_table := t.table_name;
      SELECT string_agg(format('%I', col), ', '), string_agg(format('r.%I', col), ', ') INTO col_list, row_list
      FROM jsonb_array_elements_text(manifest->'tables'->t.table_name->'columns') col;
      EXECUTE format(
        'INSERT INTO public.%1$I (%2$s)
         SELECT %3$s FROM public.admin_import_chunks c
         CROSS JOIN LATERAL jsonb_populate_recordset(NULL::public.%1$I, c.rows) r
         WHERE c.import_id = $1 AND c.table_name = %4$L
         ORDER BY c.seq
         ON CONFLICT DO NOTHING',
        t.table_name, col_list, row_list, t.table_name
      ) USING v_import;
      GET DIAGNOSTICS inserted = ROW_COUNT;

      -- A row skipped by some other unique index is lost data, not "already there".
      SELECT string_agg(format('x.%1$I = r.%1$I', k), ' AND ') INTO key_match FROM unnest(t.key_columns) k;
      EXECUTE format(
        'SELECT count(*)::int FROM public.admin_import_chunks c
         CROSS JOIN LATERAL jsonb_populate_recordset(NULL::public.%1$I, c.rows) r
         WHERE c.import_id = $1 AND c.table_name = %2$L
           AND EXISTS (SELECT 1 FROM public.%1$I x WHERE %3$s)',
        t.table_name, t.table_name, key_match
      ) INTO present USING v_import;
      IF present < expected THEN
        RAISE EXCEPTION '% rows would be dropped because they clash with different existing rows', expected - present;
      END IF;

      report := report || jsonb_build_object('table', t.table_name, 'rows', expected, 'new', inserted, 'existing', expected - inserted);
    END LOOP;

    IF NOT do_commit THEN
      RAISE EXCEPTION USING ERRCODE = 'AD001', MESSAGE = 'dry run';
    END IF;

    DELETE FROM public.admin_import_chunks WHERE import_id = v_import;
    INSERT INTO public.admin_audit_log (actor, action, reason, detail)
    VALUES (req->>'actor', 'import', COALESCE(req->>'reason', ''),
            jsonb_build_object('source', manifest->>'source', 'tables', report));
  EXCEPTION
    WHEN SQLSTATE 'AD001' THEN
      RETURN jsonb_build_object('status', 'dry_run_ok', 'tables', report);
    WHEN OTHERS THEN
      RETURN jsonb_build_object('status', 'failed', 'message', format('%s: %s', current_table, SQLERRM));
  END;

  RETURN jsonb_build_object('status', 'committed', 'tables', report);
END;
$fn$;

-- PostgREST applies a function's own statement_timeout; the default (8s on Supabase) is too short here.
ALTER FUNCTION public.admin_import_run(jsonb) SET statement_timeout = '5min';

DO $grant$
DECLARE
  fn text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
  FOREACH fn IN ARRAY ARRAY[
    'admin_overview(jsonb)', 'admin_search_sessions(jsonb)', 'admin_get_session(jsonb)',
    'admin_list_players(jsonb)', 'admin_history(jsonb)', 'admin_apply_edit(jsonb)', 'admin_undo_edit(jsonb)',
    'admin_import_stage(jsonb)', 'admin_import_discard(jsonb)', 'admin_import_run(jsonb)',
    'admin_api_key_create(jsonb)', 'admin_api_key_list(jsonb)', 'admin_api_key_revoke(jsonb)', 'admin_api_key_check(jsonb)'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', fn);
  END LOOP;
  -- internal helpers: reachable only from the functions above
  EXECUTE 'REVOKE ALL ON FUNCTION public.admin_write_row(text, uuid, jsonb) FROM PUBLIC, anon, authenticated';
  EXECUTE 'REVOKE ALL ON FUNCTION public.admin_read_row(text, uuid) FROM PUBLIC, anon, authenticated';
  EXECUTE 'REVOKE ALL ON FUNCTION public.admin_import_tables() FROM PUBLIC, anon, authenticated';
END
$grant$;

NOTIFY pgrst, 'reload schema';
