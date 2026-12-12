-- Corrective Migration 008: Safe Explicit Predicate for Visitor Analytics "Delete All"
-- Target: Fix "DELETE requires a WHERE clause" (pg_safeupdate) in admin_execute_visitor_cleanup()
-- Notes:
-- - Does NOT rerun or modify Migrations 001-007.
-- - Does NOT execute any DELETE or modify live rows during deployment.
-- - Uses public.visitor_events.id (UUID PRIMARY KEY, NOT NULL per Migration 005) for DELETE FROM public.visitor_events WHERE id IS NOT NULL.
-- - Preserves Admin Owner authorization (public.is_admin()), SECURITY DEFINER, search_path, function signatures, RLS/table structure, audit logging, and strict EXECUTE grants.

BEGIN;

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
    SELECT COUNT(*) INTO v_count
    FROM public.visitor_events
    WHERE visited_at < v_cutoff;
  ELSIF p_mode = 'custom_date' THEN
    IF p_before_date IS NULL THEN
      RAISE EXCEPTION 'Please select a valid cutoff date.';
    END IF;
    SELECT COUNT(*) INTO v_count
    FROM public.visitor_events
    WHERE visited_at < p_before_date;
  ELSIF p_mode = 'delete_all' THEN
    SELECT COUNT(*) INTO v_count
    FROM public.visitor_events
    WHERE id IS NOT NULL;
  ELSE
    RAISE EXCEPTION 'Invalid cleanup mode.';
  END IF;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_preview_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_preview_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) TO authenticated;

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
    v_criteria := format(
      'Deleted visitor records older than %s day(s) (before %s)',
      p_days,
      to_char(v_cutoff AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC')
    );

    DELETE FROM public.visitor_events
    WHERE visited_at < v_cutoff;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_mode = 'custom_date' THEN
    IF p_before_date IS NULL THEN
      RAISE EXCEPTION 'Please select a valid cutoff date.';
    END IF;
    v_cutoff := p_before_date;
    v_criteria := format(
      'Deleted visitor records recorded before %s',
      to_char(v_cutoff AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC')
    );

    DELETE FROM public.visitor_events
    WHERE visited_at < v_cutoff;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

  ELSIF p_mode = 'delete_all' THEN
    v_criteria := 'Deleted all visitor analytics records';

    -- Explicit primary-key predicate required by pg_safeupdate; targets ONLY public.visitor_events
    DELETE FROM public.visitor_events
    WHERE id IS NOT NULL;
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

COMMIT;
