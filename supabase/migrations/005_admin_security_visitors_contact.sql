-- ============================================================================
-- Migration 005: Single Admin Lock, Password Renewal, Visitor Tracking,
-- Contact Submissions with Rate Limiting & Automatic Notifications
-- ============================================================================

-- 1. Enforce fixed single admin email: gowtham892522@gmail.com
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'admin_owners_fixed_email_check'
      AND conrelid = 'public.admin_owners'::regclass
  ) THEN
    ALTER TABLE public.admin_owners
      ADD CONSTRAINT admin_owners_fixed_email_check CHECK (lower(email) = 'gowtham892522@gmail.com');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.admin_owners
      WHERE user_id = auth.uid()
        AND lower(email) = 'gowtham892522@gmail.com'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Restrict bootstrap_admin_owner() strictly to gowtham892522@gmail.com
CREATE OR REPLACE FUNCTION public.bootstrap_admin_owner()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF lower(COALESCE(v_email, '')) <> 'gowtham892522@gmail.com' THEN
    RETURN FALSE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.admin_owners WHERE user_id = v_uid) THEN
    -- Reject any new ownership claim if admin_owners already contains any record;
    -- never delete or replace an existing owner row.
    SELECT COUNT(*) INTO v_count FROM public.admin_owners;
    IF v_count > 0 THEN
      RETURN FALSE;
    END IF;

    INSERT INTO public.admin_owners (user_id, email)
    VALUES (v_uid, 'gowtham892522@gmail.com');
  END IF;

  UPDATE public.categories SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.profiles SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.experiences SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.skills SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.education SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.projects SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.certificates SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.languages SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.custom_contents SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.career_profiles SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.resume_settings SET user_id = v_uid WHERE user_id IS NULL;
  UPDATE public.site_settings SET user_id = v_uid WHERE user_id IS NULL;

  INSERT INTO public.admin_security_settings (owner_user_id, password_changed_at, next_password_due_at, renewal_status)
  VALUES (v_uid, now(), now() + interval '6 months', 'active')
  ON CONFLICT (owner_user_id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id, notification_email)
  VALUES (v_uid, 'gowtham892522@gmail.com')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_admin_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bootstrap_admin_owner() TO authenticated;

-- 2. Admin Security Settings (6-month password renewal tracking; NO passwords stored)
CREATE TABLE IF NOT EXISTS public.admin_security_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  next_password_due_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '6 months'),
  renewal_status TEXT NOT NULL DEFAULT 'active'
    CHECK (renewal_status IN ('active', 'due_30d', 'due_7d', 'due_1d', 'due_today', 'overdue')),
  last_reminder_sent_at TIMESTAMPTZ,
  last_reminder_stage TEXT
    CHECK (last_reminder_stage IN ('30d', '7d', '1d', 'due', 'overdue')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_admin_security_updated_at ON public.admin_security_settings;
CREATE TRIGGER trg_admin_security_updated_at
  BEFORE UPDATE ON public.admin_security_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.admin_security_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only owner can manage admin security settings" ON public.admin_security_settings;
CREATE POLICY "Only owner can manage admin security settings"
  ON public.admin_security_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND owner_user_id = auth.uid())
  WITH CHECK (public.is_admin() AND owner_user_id = auth.uid());

-- Server-side password strength validator (mirrors frontend 5 rules; never stores password)
CREATE OR REPLACE FUNCTION public.validate_password_policy(candidate TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF candidate IS NULL OR char_length(candidate) < 8 THEN
    RETURN FALSE;
  END IF;
  IF candidate !~ '[a-z]' THEN RETURN FALSE; END IF;
  IF candidate !~ '[A-Z]' THEN RETURN FALSE; END IF;
  IF candidate !~ '[0-9]' THEN RETURN FALSE; END IF;
  IF candidate !~ '[@#$%!&]' THEN RETURN FALSE; END IF;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_password_policy(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_password_policy(TEXT) TO authenticated;

-- Record password change date & reset 6-calendar-month renewal schedule
CREATE OR REPLACE FUNCTION public.record_password_change()
RETURNS public.admin_security_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.admin_security_settings;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  INSERT INTO public.admin_security_settings (
    owner_user_id,
    password_changed_at,
    next_password_due_at,
    renewal_status,
    last_reminder_sent_at,
    last_reminder_stage
  )
  VALUES (v_uid, now(), now() + interval '6 months', 'active', NULL, NULL)
  ON CONFLICT (owner_user_id) DO UPDATE SET
    password_changed_at = now(),
    next_password_due_at = now() + interval '6 months',
    renewal_status = 'active',
    last_reminder_sent_at = NULL,
    last_reminder_stage = NULL
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.record_password_change() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_password_change() TO authenticated;

-- Deduplicated 6-month renewal reminder evaluator (30d, 7d, 1d, due, overdue)
CREATE OR REPLACE FUNCTION public.sync_password_renewal_reminders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.admin_security_settings;
  v_days INTEGER;
  v_next_status TEXT;
  v_stage TEXT;
  v_title TEXT;
  v_msg TEXT;
  v_created BOOLEAN := FALSE;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  FOR rec IN SELECT * FROM public.admin_security_settings LOOP
    v_days := CEIL(EXTRACT(EPOCH FROM (rec.next_password_due_at - now())) / 86400.0)::INTEGER;

    IF v_days <= 0 AND rec.next_password_due_at < date_trunc('day', now()) THEN
      v_next_status := 'overdue';
      v_stage := 'overdue';
      v_title := 'Password Renewal Overdue';
      v_msg := format('Your 6-month Admin password renewal was due on %s. Please update your password in Account Settings.', to_char(rec.next_password_due_at, 'YYYY-MM-DD'));
    ELSIF v_days <= 0 THEN
      v_next_status := 'due_today';
      v_stage := 'due';
      v_title := 'Password Renewal Due Today';
      v_msg := 'Your 6-month Admin password renewal is due today. Please set a new strong password.';
    ELSIF v_days <= 1 THEN
      v_next_status := 'due_1d';
      v_stage := '1d';
      v_title := 'Password Renewal Reminder (1 Day Left)';
      v_msg := 'Your Admin password expires in 1 day. Please update it in Account Settings.';
    ELSIF v_days <= 7 THEN
      v_next_status := 'due_7d';
      v_stage := '7d';
      v_title := 'Password Renewal Reminder (7 Days Left)';
      v_msg := format('Your Admin password renewal is due in %s days (%s).', v_days, to_char(rec.next_password_due_at, 'YYYY-MM-DD'));
    ELSIF v_days <= 30 THEN
      v_next_status := 'due_30d';
      v_stage := '30d';
      v_title := 'Password Renewal Reminder (30 Days Left)';
      v_msg := format('Your 6-month Admin password renewal is coming up in %s days (%s).', v_days, to_char(rec.next_password_due_at, 'YYYY-MM-DD'));
    ELSE
      v_next_status := 'active';
      v_stage := NULL;
    END IF;

    IF v_stage IS NOT NULL AND (
      rec.last_reminder_stage IS DISTINCT FROM v_stage
      OR (v_stage = 'overdue' AND (rec.last_reminder_sent_at IS NULL OR rec.last_reminder_sent_at < now() - interval '7 days'))
    ) THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, category, is_read)
      VALUES (rec.owner_user_id, v_title, v_msg, CASE WHEN v_stage IN ('due', 'overdue') THEN 'warning' ELSE 'info' END, 'security', false);

      UPDATE public.admin_security_settings
      SET renewal_status = v_next_status,
          last_reminder_stage = v_stage,
          last_reminder_sent_at = now()
      WHERE id = rec.id;

      v_created := TRUE;
    ELSE
      UPDATE public.admin_security_settings
      SET renewal_status = v_next_status
      WHERE id = rec.id AND renewal_status IS DISTINCT FROM v_next_status;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('reminder_created', v_created);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_password_renewal_reminders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_password_renewal_reminders() TO authenticated, service_role;

-- Public-safe read-only boolean/status hint for Login page (ZERO writes / ZERO notifications inserted)
CREATE OR REPLACE FUNCTION public.get_login_renewal_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.admin_security_settings;
  v_days INTEGER;
  v_status TEXT;
BEGIN
  SELECT * INTO rec FROM public.admin_security_settings LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('has_owner', false, 'renewal_due', false);
  END IF;

  v_days := CEIL(EXTRACT(EPOCH FROM (rec.next_password_due_at - now())) / 86400.0)::INTEGER;
  IF v_days <= 0 AND rec.next_password_due_at < date_trunc('day', now()) THEN
    v_status := 'overdue';
  ELSIF v_days <= 0 THEN
    v_status := 'due_today';
  ELSIF v_days <= 1 THEN
    v_status := 'due_1d';
  ELSIF v_days <= 7 THEN
    v_status := 'due_7d';
  ELSIF v_days <= 30 THEN
    v_status := 'due_30d';
  ELSE
    v_status := 'active';
  END IF;

  RETURN jsonb_build_object(
    'has_owner', true,
    'renewal_due', v_status <> 'active',
    'renewal_status', v_status,
    'days_remaining', CASE WHEN v_status <> 'active' THEN GREATEST(v_days, 0) ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_login_renewal_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_login_renewal_status() TO anon, authenticated;

-- 3. Notification Preferences Table
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT true,
  email_on_contact BOOLEAN NOT NULL DEFAULT false,
  email_on_password_renewal BOOLEAN NOT NULL DEFAULT false,
  notification_email TEXT NOT NULL DEFAULT 'gowtham892522@gmail.com',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_notification_prefs_updated_at ON public.notification_preferences;
CREATE TRIGGER trg_notification_prefs_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Only owner manages notification preferences" ON public.notification_preferences;
CREATE POLICY "Only owner manages notification preferences"
  ON public.notification_preferences
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND user_id = auth.uid())
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- 4. Privacy-Conscious Visitor Analytics (visitor_events)
CREATE TABLE IF NOT EXISTS public.visitor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anonymous_visitor_id TEXT NOT NULL CHECK (char_length(trim(anonymous_visitor_id)) BETWEEN 8 AND 100),
  page_path TEXT NOT NULL DEFAULT '/',
  section_name TEXT NOT NULL DEFAULT 'Home',
  device_category TEXT NOT NULL DEFAULT 'Desktop'
    CHECK (device_category IN ('Desktop', 'Tablet', 'Mobile', 'Unknown')),
  browser_category TEXT NOT NULL DEFAULT 'Other'
    CHECK (browser_category IN ('Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Other')),
  referral_source TEXT DEFAULT 'Direct',
  visited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_events_visited_at ON public.visitor_events(visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_events_anon_id ON public.visitor_events(anonymous_visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitor_events_section ON public.visitor_events(section_name);

ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can insert privacy-conscious visitor event" ON public.visitor_events;
CREATE POLICY "Public can insert privacy-conscious visitor event"
  ON public.visitor_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(anonymous_visitor_id)) BETWEEN 8 AND 100
    AND char_length(trim(page_path)) BETWEEN 1 AND 120
    AND char_length(trim(section_name)) BETWEEN 1 AND 80
    AND char_length(COALESCE(referral_source, '')) <= 200
  );

-- Rate limit & integrity trigger for anonymous visitor analytics
CREATE OR REPLACE FUNCTION public.enforce_visitor_event_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_count INTEGER;
  v_burst_count INTEGER;
BEGIN
  NEW.visited_at := now();
  NEW.referral_source := left(COALESCE(NULLIF(trim(NEW.referral_source), ''), 'Direct'), 200);

  SELECT COUNT(*) INTO v_session_count
  FROM public.visitor_events
  WHERE anonymous_visitor_id = NEW.anonymous_visitor_id
    AND visited_at > now() - interval '10 minutes';

  IF v_session_count >= 60 THEN
    RAISE EXCEPTION 'Visitor analytics rate limit exceeded for this session.';
  END IF;

  SELECT COUNT(*) INTO v_burst_count
  FROM public.visitor_events
  WHERE visited_at > now() - interval '1 minute';

  IF v_burst_count >= 300 THEN
    RAISE EXCEPTION 'Visitor analytics burst limit exceeded.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_visitor_event_rate_limit() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_visitor_event_rate_limit ON public.visitor_events;
CREATE TRIGGER trg_visitor_event_rate_limit
  BEFORE INSERT ON public.visitor_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_visitor_event_rate_limit();

DROP POLICY IF EXISTS "Only owner can read visitor events" ON public.visitor_events;
CREATE POLICY "Only owner can read visitor events"
  ON public.visitor_events
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Only owner can delete visitor events" ON public.visitor_events;
CREATE POLICY "Only owner can delete visitor events"
  ON public.visitor_events
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 5. Contact Submissions (separate from anonymous browsing analytics)
CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL CHECK (char_length(trim(sender_name)) BETWEEN 1 AND 120),
  sender_email TEXT NOT NULL CHECK (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) BETWEEN 1 AND 200),
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 4000),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_status TEXT NOT NULL DEFAULT 'unread' CHECK (read_status IN ('unread', 'read')),
  reply_status TEXT NOT NULL DEFAULT 'pending' CHECK (reply_status IN ('pending', 'replied', 'archived')),
  admin_notes TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_contact_submissions_submitted ON public.contact_submissions(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_submissions_read_status ON public.contact_submissions(read_status);
CREATE INDEX IF NOT EXISTS idx_contact_submissions_email ON public.contact_submissions(sender_email);

ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can insert valid contact submission" ON public.contact_submissions;
CREATE POLICY "Public can insert valid contact submission"
  ON public.contact_submissions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(sender_name)) BETWEEN 1 AND 120
    AND char_length(trim(subject)) BETWEEN 1 AND 200
    AND char_length(trim(message)) BETWEEN 1 AND 4000
    AND read_status = 'unread'
    AND reply_status = 'pending'
    AND COALESCE(admin_notes, '') = ''
  );

DROP POLICY IF EXISTS "Only owner can read contact submissions" ON public.contact_submissions;
CREATE POLICY "Only owner can read contact submissions"
  ON public.contact_submissions
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Only owner can update contact submissions" ON public.contact_submissions;
CREATE POLICY "Only owner can update contact submissions"
  ON public.contact_submissions
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Only owner can delete contact submissions" ON public.contact_submissions;
CREATE POLICY "Only owner can delete contact submissions"
  ON public.contact_submissions
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Link notifications to contact submissions for one-click open
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS related_submission_id UUID REFERENCES public.contact_submissions(id) ON DELETE SET NULL;

-- Disable anonymous INSERT on legacy contact_messages table and remove any
-- prior submission triggers BEFORE importing historical rows so large datasets,
-- original timestamps, and read/unread states migrate cleanly without triggering
-- public rate limits or duplicate notifications.
DROP POLICY IF EXISTS "Public can submit contact message" ON public.contact_messages;
DROP TRIGGER IF EXISTS trg_contact_rate_limit ON public.contact_submissions;
DROP TRIGGER IF EXISTS trg_notify_admin_contact ON public.contact_submissions;

INSERT INTO public.contact_submissions (
  id,
  owner_user_id,
  sender_name,
  sender_email,
  subject,
  message,
  submitted_at,
  read_status,
  reply_status,
  admin_notes
)
SELECT
  id,
  owner_user_id,
  left(trim(sender_name), 120),
  sender_email,
  left(trim(subject), 200),
  left(trim(message), 4000),
  created_at,
  CASE WHEN is_read THEN 'read' ELSE 'unread' END,
  'pending',
  ''
FROM public.contact_messages
WHERE char_length(trim(sender_name)) >= 1
  AND char_length(trim(subject)) >= 1
  AND char_length(trim(message)) >= 1
  AND sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
ON CONFLICT (id) DO NOTHING;

-- Server-side field sanitization & rate limiting for genuinely new contact_submissions
CREATE OR REPLACE FUNCTION public.enforce_contact_submission_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email_count INTEGER;
  v_burst_count INTEGER;
  v_owner_uid UUID;
BEGIN
  -- Force authoritative server values so callers cannot spoof timestamps, owner, or triage fields
  NEW.submitted_at := now();
  NEW.read_status := 'unread';
  NEW.reply_status := 'pending';
  NEW.admin_notes := '';

  SELECT user_id INTO v_owner_uid
  FROM public.admin_owners
  WHERE lower(email) = 'gowtham892522@gmail.com'
  LIMIT 1;
  NEW.owner_user_id := v_owner_uid;

  SELECT COUNT(*) INTO v_email_count
  FROM public.contact_submissions
  WHERE lower(sender_email) = lower(NEW.sender_email)
    AND submitted_at > now() - interval '15 minutes';

  IF v_email_count >= 5 THEN
    RAISE EXCEPTION 'Too many enquiries submitted recently from this email. Please wait a few minutes before trying again.';
  END IF;

  SELECT COUNT(*) INTO v_burst_count
  FROM public.contact_submissions
  WHERE submitted_at > now() - interval '5 minutes';

  IF v_burst_count >= 25 THEN
    RAISE EXCEPTION 'Contact form is temporarily busy. Please try again in a few minutes.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_contact_submission_rate_limit() FROM PUBLIC;

CREATE TRIGGER trg_contact_rate_limit
  BEFORE INSERT ON public.contact_submissions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_contact_submission_rate_limit();

-- Automatic Admin Notification on genuinely new Contact Form Submissions
CREATE OR REPLACE FUNCTION public.notify_admin_on_contact_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_uid UUID;
  v_preview TEXT;
BEGIN
  SELECT user_id INTO v_owner_uid
  FROM public.admin_owners
  WHERE lower(email) = 'gowtham892522@gmail.com'
  LIMIT 1;

  IF v_owner_uid IS NULL THEN
    v_owner_uid := NEW.owner_user_id;
  END IF;

  IF v_owner_uid IS NOT NULL THEN
    v_preview := left(NEW.message, 180);
    INSERT INTO public.notifications (
      user_id,
      title,
      message,
      notification_type,
      category,
      is_read,
      related_submission_id
    )
    VALUES (
      v_owner_uid,
      'New Contact Message Received!',
      format(
        'Sender: %s | Email: %s | Subject: %s | Message: %s | Received: %s',
        NEW.sender_name,
        NEW.sender_email,
        NEW.subject,
        v_preview,
        to_char(NEW.submitted_at, 'YYYY-MM-DD HH24:MI UTC')
      ),
      'info',
      'contact',
      false,
      NEW.id
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_admin_on_contact_submission() FROM PUBLIC;

CREATE TRIGGER trg_notify_admin_contact
  AFTER INSERT ON public.contact_submissions
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_contact_submission();

-- 6. Explicit Least-Privilege Table GRANT and REVOKE Controls
REVOKE ALL ON TABLE public.admin_owners FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_owners TO authenticated;
GRANT ALL ON TABLE public.admin_owners TO service_role;

REVOKE ALL ON TABLE public.admin_security_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_security_settings TO authenticated;
GRANT ALL ON TABLE public.admin_security_settings TO service_role;

REVOKE ALL ON TABLE public.notification_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_preferences TO authenticated;
GRANT ALL ON TABLE public.notification_preferences TO service_role;

REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;

REVOKE ALL ON TABLE public.visitor_events FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.visitor_events TO anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.visitor_events TO authenticated;
GRANT ALL ON TABLE public.visitor_events TO service_role;

REVOKE ALL ON TABLE public.contact_submissions FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.contact_submissions TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.contact_submissions TO authenticated;
GRANT ALL ON TABLE public.contact_submissions TO service_role;

-- 7. Enable Realtime only for contact_submissions and admin_security_settings
-- (omit high-volume visitor_events from Realtime WAL replication)
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY['contact_submissions', 'admin_security_settings'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'visitor_events'
    ) THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.visitor_events;
    END IF;
    FOREACH tbl IN ARRAY tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END LOOP;
  END IF;
END;
$$;
