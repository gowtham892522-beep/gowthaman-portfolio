-- ============================================================================
-- Migration 007: Visitor Analytics Automatic Retention & Custom Cleanup
-- ============================================================================
-- IMPORTANT:
-- - Does NOT modify or rerun migrations 001–006.
-- - Does NOT execute any immediate DELETE on public.visitor_events during setup.
-- - Default retention period is 30 days, enforced by daily pg_cron execution.

-- 1. Visitor Retention Configuration Table (Admin-Only)
CREATE TABLE IF NOT EXISTS public.visitor_retention_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  retention_days INTEGER NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 1 AND 3650),
  auto_cleanup_enabled BOOLEAN NOT NULL DEFAULT true,
  last_cleanup_at TIMESTAMPTZ,
  last_cleanup_deleted_count INTEGER NOT NULL DEFAULT 0 CHECK (last_cleanup_deleted_count >= 0),
  last_cleanup_type TEXT
    CHECK (last_cleanup_type IN ('scheduled', 'manual_retention', 'custom_days', 'custom_date', 'delete_all')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_retention_owner
  ON public.visitor_retention_settings(owner_user_id);

DROP TRIGGER IF EXISTS trg_visitor_retention_updated_at ON public.visitor_retention_settings;
CREATE TRIGGER trg_visitor_retention_updated_at
  BEFORE UPDATE ON public.visitor_retention_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.visitor_retention_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only owner manages visitor retention settings" ON public.visitor_retention_settings;
CREATE POLICY "Only owner manages visitor retention settings"
  ON public.visitor_retention_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND owner_user_id = auth.uid())
  WITH CHECK (public.is_admin() AND owner_user_id = auth.uid());

REVOKE ALL ON TABLE public.visitor_retention_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.visitor_retention_settings TO authenticated;
GRANT ALL ON TABLE public.visitor_retention_settings TO service_role;

-- 2. Visitor Cleanup Execution Audit Log (Admin Read-Only via RLS)
CREATE TABLE IF NOT EXISTS public.visitor_cleanup_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  execution_type TEXT NOT NULL
    CHECK (execution_type IN ('scheduled', 'manual_retention', 'custom_days', 'custom_date', 'delete_all')),
  deleted_count INTEGER NOT NULL DEFAULT 0 CHECK (deleted_count >= 0),
  retention_days_applied INTEGER,
  cutoff_timestamp TIMESTAMPTZ,
  criteria_description TEXT NOT NULL DEFAULT '',
  executed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_cleanup_logs_executed_at
  ON public.visitor_cleanup_logs(executed_at DESC);

ALTER TABLE public.visitor_cleanup_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only owner can read visitor cleanup logs" ON public.visitor_cleanup_logs;
CREATE POLICY "Only owner can read visitor cleanup logs"
  ON public.visitor_cleanup_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

REVOKE ALL ON TABLE public.visitor_cleanup_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.visitor_cleanup_logs TO authenticated;
GRANT ALL ON TABLE public.visitor_cleanup_logs TO service_role;

-- Seed default 30-day retention configuration for existing fixed owner if registered
-- (Does NOT delete any visitor_events records during migration)
INSERT INTO public.visitor_retention_settings (owner_user_id, retention_days, auto_cleanup_enabled)
SELECT user_id, 30, true
FROM public.admin_owners
WHERE lower(email) = 'gowtham892522@gmail.com'
ON CONFLICT (owner_user_id) DO NOTHING;

-- 3. Scheduled Backend Cleanup Function (pg_cron & service_role ONLY — NO public/authenticated EXECUTE)
-- Fail-closed: aborts without deleting any records if the configured Admin owner
-- or visitor_retention_settings row is missing.
CREATE OR REPLACE FUNCTION public.execute_visitor_retention_cleanup()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_uid UUID;
  v_retention_days INTEGER;
  v_enabled BOOLEAN;
  v_cutoff TIMESTAMPTZ;
  v_deleted INTEGER := 0;
  v_now TIMESTAMPTZ := now();
  v_criteria TEXT;
BEGIN
  SELECT user_id INTO v_owner_uid
  FROM public.admin_owners
  WHERE lower(email) = 'gowtham892522@gmail.com'
  LIMIT 1;

  IF v_owner_uid IS NULL THEN
    RETURN jsonb_build_object(
      'skipped', true,
      'error', true,
      'reason', 'Configured Admin owner (gowtham892522@gmail.com) not found in admin_owners. Cleanup aborted without deleting records.',
      'deleted_count', 0
    );
  END IF;

  SELECT retention_days, auto_cleanup_enabled
  INTO v_retention_days, v_enabled
  FROM public.visitor_retention_settings
  WHERE owner_user_id = v_owner_uid
  LIMIT 1;

  IF NOT FOUND OR v_retention_days IS NULL THEN
    RETURN jsonb_build_object(
      'skipped', true,
      'error', true,
      'reason', 'Visitor retention configuration missing for Admin owner. Cleanup aborted without deleting records.',
      'deleted_count', 0
    );
  END IF;

  IF NOT v_enabled THEN
    RETURN jsonb_build_object(
      'skipped', true,
      'error', false,
      'reason', 'Automatic retention cleanup is paused.',
      'deleted_count', 0
    );
  END IF;

  v_cutoff := v_now - make_interval(days => v_retention_days);
  v_criteria := format(
    'Automatic scheduled cleanup older than %s day(s) (before %s)',
    v_retention_days,
    to_char(v_cutoff AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC')
  );

  DELETE FROM public.visitor_events
  WHERE visited_at < v_cutoff;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  INSERT INTO public.visitor_cleanup_logs (
    owner_user_id,
    execution_type,
    deleted_count,
    retention_days_applied,
    cutoff_timestamp,
    criteria_description,
    executed_at
  )
  VALUES (
    v_owner_uid,
    'scheduled',
    v_deleted,
    v_retention_days,
    v_cutoff,
    v_criteria,
    v_now
  );

  UPDATE public.visitor_retention_settings
  SET last_cleanup_at = v_now,
      last_cleanup_deleted_count = v_deleted,
      last_cleanup_type = 'scheduled'
  WHERE owner_user_id = v_owner_uid;

  RETURN jsonb_build_object(
    'skipped', false,
    'error', false,
    'deleted_count', v_deleted,
    'retention_days', v_retention_days,
    'cutoff', v_cutoff,
    'executed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.execute_visitor_retention_cleanup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_visitor_retention_cleanup() TO service_role, postgres;

-- 4. Admin-Only RPC: Fetch Retention Status, Recent Logs & Scheduler Info
CREATE OR REPLACE FUNCTION public.admin_get_visitor_retention_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_settings public.visitor_retention_settings;
  v_logs JSONB := '[]'::jsonb;
  v_cron_scheduled BOOLEAN := false;
  v_cron_expr TEXT := '15 2 * * *';
  v_next_run TIMESTAMPTZ;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  INSERT INTO public.visitor_retention_settings (owner_user_id, retention_days, auto_cleanup_enabled)
  VALUES (v_uid, 30, true)
  ON CONFLICT (owner_user_id) DO NOTHING;

  SELECT * INTO v_settings
  FROM public.visitor_retention_settings
  WHERE owner_user_id = v_uid
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  INTO v_logs
  FROM (
    SELECT *
    FROM public.visitor_cleanup_logs
    ORDER BY executed_at DESC
    LIMIT 15
  ) t;

  BEGIN
    SELECT active, schedule
    INTO v_cron_scheduled, v_cron_expr
    FROM cron.job
    WHERE jobname = 'visitor-events-daily-retention'
    LIMIT 1;
    v_cron_scheduled := COALESCE(v_cron_scheduled, false);
    v_cron_expr := COALESCE(v_cron_expr, '15 2 * * *');
  EXCEPTION WHEN OTHERS THEN
    v_cron_scheduled := false;
    v_cron_expr := '15 2 * * *';
  END;

  IF v_settings.auto_cleanup_enabled THEN
    v_next_run := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' + interval '2 hours 15 minutes';
    IF v_next_run <= now() THEN
      v_next_run := v_next_run + interval '1 day';
    END IF;
  ELSE
    v_next_run := NULL;
  END IF;

  RETURN jsonb_build_object(
    'settings', to_jsonb(v_settings),
    'logs', v_logs,
    'cron_scheduled', v_cron_scheduled,
    'cron_expression', v_cron_expr,
    'next_scheduled_run_at', v_next_run
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_visitor_retention_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_visitor_retention_status() TO authenticated;

-- 5. Admin-Only RPC: Update Retention Period Setting
CREATE OR REPLACE FUNCTION public.admin_update_visitor_retention(
  p_retention_days INTEGER,
  p_auto_cleanup_enabled BOOLEAN DEFAULT true
)
RETURNS public.visitor_retention_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.visitor_retention_settings;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  IF p_retention_days IS NULL OR p_retention_days < 1 OR p_retention_days > 3650 THEN
    RAISE EXCEPTION 'Retention period must be between 1 and 3650 days.';
  END IF;

  INSERT INTO public.visitor_retention_settings (
    owner_user_id,
    retention_days,
    auto_cleanup_enabled
  )
  VALUES (v_uid, p_retention_days, COALESCE(p_auto_cleanup_enabled, true))
  ON CONFLICT (owner_user_id) DO UPDATE SET
    retention_days = EXCLUDED.retention_days,
    auto_cleanup_enabled = EXCLUDED.auto_cleanup_enabled
  RETURNING * INTO v_row;

  INSERT INTO public.activity_logs (user_id, action, entity_type, description)
  VALUES (
    v_uid,
    'update',
    'visitor_retention',
    format('Updated visitor data retention to %s day(s) (auto cleanup: %s)', p_retention_days, CASE WHEN COALESCE(p_auto_cleanup_enabled, true) THEN 'enabled' ELSE 'paused' END)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_visitor_retention(INTEGER, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_visitor_retention(INTEGER, BOOLEAN) TO authenticated;

-- 6. Admin-Only RPC: Preview Custom Cleanup Count on public.visitor_events ONLY
CREATE OR REPLACE FUNCTION public.admin_preview_visitor_cleanup(
  p_mode TEXT,
  p_days INTEGER DEFAULT NULL,
  p_before_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
  v_cutoff TIMESTAMPTZ;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  IF p_mode = 'custom_days' THEN
    IF p_days IS NULL OR p_days < 1 OR p_days > 3650 THEN
      RAISE EXCEPTION 'Please provide a valid number of days (1 to 3650).';
    END IF;
    v_cutoff := now() - make_interval(days => p_days);
    SELECT COUNT(*) INTO v_count FROM public.visitor_events WHERE visited_at < v_cutoff;
  ELSIF p_mode = 'custom_date' THEN
    IF p_before_date IS NULL THEN
      RAISE EXCEPTION 'Please select a valid cutoff date.';
    END IF;
    SELECT COUNT(*) INTO v_count FROM public.visitor_events WHERE visited_at < p_before_date;
  ELSIF p_mode = 'delete_all' THEN
    SELECT COUNT(*) INTO v_count FROM public.visitor_events;
  ELSE
    RAISE EXCEPTION 'Invalid cleanup mode.';
  END IF;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_preview_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_preview_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) TO authenticated;

-- 7. Admin-Only RPC: Execute Custom Delete Strictly on public.visitor_events
CREATE OR REPLACE FUNCTION public.admin_execute_visitor_cleanup(
  p_mode TEXT,
  p_days INTEGER DEFAULT NULL,
  p_before_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_deleted INTEGER := 0;
  v_cutoff TIMESTAMPTZ := NULL;
  v_now TIMESTAMPTZ := now();
  v_criteria TEXT;
  v_applied_days INTEGER := NULL;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  IF p_mode = 'custom_days' THEN
    IF p_days IS NULL OR p_days < 1 OR p_days > 3650 THEN
      RAISE EXCEPTION 'Please provide a valid number of days (1 to 3650).';
    END IF;
    v_applied_days := p_days;
    v_cutoff := v_now - make_interval(days => p_days);
    v_criteria := format('Deleted visitor records older than %s day(s) (before %s)', p_days, to_char(v_cutoff AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC'));

    DELETE FROM public.visitor_events WHERE visited_at < v_cutoff;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_mode = 'custom_date' THEN
    IF p_before_date IS NULL THEN
      RAISE EXCEPTION 'Please select a valid cutoff date.';
    END IF;
    v_cutoff := p_before_date;
    v_criteria := format('Deleted visitor records recorded before %s', to_char(v_cutoff AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC'));

    DELETE FROM public.visitor_events WHERE visited_at < v_cutoff;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_mode = 'delete_all' THEN
    v_criteria := 'Deleted all visitor analytics records';

    DELETE FROM public.visitor_events;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSE
    RAISE EXCEPTION 'Invalid cleanup mode.';
  END IF;

  INSERT INTO public.visitor_cleanup_logs (
    owner_user_id,
    execution_type,
    deleted_count,
    retention_days_applied,
    cutoff_timestamp,
    criteria_description,
    executed_at
  )
  VALUES (
    v_uid,
    p_mode,
    v_deleted,
    v_applied_days,
    v_cutoff,
    v_criteria,
    v_now
  );

  INSERT INTO public.visitor_retention_settings (
    owner_user_id,
    retention_days,
    auto_cleanup_enabled,
    last_cleanup_at,
    last_cleanup_deleted_count,
    last_cleanup_type
  )
  VALUES (v_uid, 30, true, v_now, v_deleted, p_mode)
  ON CONFLICT (owner_user_id) DO UPDATE SET
    last_cleanup_at = v_now,
    last_cleanup_deleted_count = v_deleted,
    last_cleanup_type = p_mode;

  INSERT INTO public.activity_logs (user_id, action, entity_type, description)
  VALUES (
    v_uid,
    'delete',
    'visitor_analytics',
    format('%s (%s record(s) removed)', v_criteria, v_deleted)
  );

  RETURN jsonb_build_object(
    'deleted_count', v_deleted,
    'execution_type', p_mode,
    'criteria_description', v_criteria,
    'executed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_execute_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_execute_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) TO authenticated;

-- 8. Schedule Daily pg_cron Cleanup Job Idempotently (02:15 UTC Daily)
-- Fails loudly if pg_cron is unavailable or registration fails (never swallows errors).
DO $$
DECLARE
  v_existing_job_id BIGINT;
  v_registered_job_id BIGINT;
  v_schedule TEXT;
  v_active BOOLEAN;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    RAISE EXCEPTION 'pg_cron extension is not available on this PostgreSQL instance. Enable pg_cron in Supabase Database Extensions before running Migration 007.';
  END IF;

  CREATE EXTENSION IF NOT EXISTS pg_cron;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE EXCEPTION 'pg_cron extension could not be enabled.';
  END IF;

  -- Remove any pre-existing job(s) with this jobname so re-runs never create duplicates
  FOR v_existing_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'visitor-events-daily-retention'
  LOOP
    PERFORM cron.unschedule(v_existing_job_id);
  END LOOP;

  v_registered_job_id := cron.schedule(
    'visitor-events-daily-retention',
    '15 2 * * *',
    'SELECT public.execute_visitor_retention_cleanup();'
  );

  SELECT schedule, active
  INTO v_schedule, v_active
  FROM cron.job
  WHERE jobid = v_registered_job_id;

  IF NOT FOUND OR v_active IS DISTINCT FROM true OR v_schedule <> '15 2 * * *' THEN
    RAISE EXCEPTION 'pg_cron job registration verification failed (jobid=%, schedule=%, active=%).', v_registered_job_id, v_schedule, v_active;
  END IF;

  RAISE NOTICE 'pg_cron enabled and verified: job "visitor-events-daily-retention" (id=%) scheduled at "%" (02:15 UTC daily).', v_registered_job_id, v_schedule;
END;
$$;

-- Return registered scheduler status cleanly in SQL Editor output
SELECT
  jobid,
  jobname,
  schedule,
  command,
  active
FROM cron.job
WHERE jobname = 'visitor-events-daily-retention';
