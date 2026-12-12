-- ============================================================================
-- Migration 006: Professional Snapshots, Full Editable Fields & Soft-Delete Trash
-- ============================================================================

-- 1. Extend profiles for full About Management
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS about_heading TEXT DEFAULT 'About Me',
  ADD COLUMN IF NOT EXISTS about_intro TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS about_paragraphs JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS career_info TEXT DEFAULT '';

-- 2. Extend skills with Active Status
ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 3. Extend projects with Role and Duration
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS role TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS duration TEXT DEFAULT '';

-- 4. Extend site_settings with editable Contact & Public Display controls
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS show_category_directory BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_resume_button BOOLEAN NOT NULL DEFAULT true;

-- 5. Add deleted_at (Soft Delete / Recoverable Trash) to content tables
ALTER TABLE public.experiences ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.skills ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.education ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.languages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.custom_contents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

-- 6. Create Professional Snapshots Table
CREATE TABLE IF NOT EXISTS public.professional_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  expanded_details TEXT DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Sparkles',
  accent_color TEXT NOT NULL DEFAULT '#2563eb',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_snapshots_user_id
  ON public.professional_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_pub_order
  ON public.professional_snapshots(is_published, deleted_at, display_order);

DROP TRIGGER IF EXISTS trg_snapshots_updated_at ON public.professional_snapshots;
CREATE TRIGGER trg_snapshots_updated_at
  BEFORE UPDATE ON public.professional_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.professional_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published active snapshots" ON public.professional_snapshots;
CREATE POLICY "Public can read published active snapshots"
  ON public.professional_snapshots
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Admin can manage snapshots" ON public.professional_snapshots;
CREATE POLICY "Admin can manage snapshots"
  ON public.professional_snapshots
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

REVOKE ALL ON TABLE public.professional_snapshots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.professional_snapshots TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.professional_snapshots TO authenticated;
GRANT ALL ON TABLE public.professional_snapshots TO service_role;

-- 7. Tighten public SELECT policies to exclude soft-deleted rows (deleted_at IS NULL)
DROP POLICY IF EXISTS "Public can read active published categories" ON public.categories;
CREATE POLICY "Public can read active published categories"
  ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active = true AND is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published experiences" ON public.experiences;
CREATE POLICY "Public can read published experiences"
  ON public.experiences FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published skills" ON public.skills;
CREATE POLICY "Public can read published skills"
  ON public.skills FOR SELECT TO anon, authenticated
  USING (is_published = true AND is_active = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published education" ON public.education;
CREATE POLICY "Public can read published education"
  ON public.education FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published projects" ON public.projects;
CREATE POLICY "Public can read published projects"
  ON public.projects FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published certificates" ON public.certificates;
CREATE POLICY "Public can read published certificates"
  ON public.certificates FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published languages" ON public.languages;
CREATE POLICY "Public can read published languages"
  ON public.languages FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Public can read published custom contents" ON public.custom_contents;
CREATE POLICY "Public can read published custom contents"
  ON public.custom_contents FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

-- 8. Update bootstrap_admin_owner() to also claim professional_snapshots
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
  IF v_uid IS NULL THEN RETURN FALSE; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF lower(COALESCE(v_email, '')) <> 'gowtham892522@gmail.com' THEN RETURN FALSE; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.admin_owners WHERE user_id = v_uid) THEN
    -- Reject any new ownership claim if admin_owners already contains any record;
    -- never delete or replace an existing owner row.
    SELECT COUNT(*) INTO v_count FROM public.admin_owners;
    IF v_count > 0 THEN
      RETURN FALSE;
    END IF;
    INSERT INTO public.admin_owners (user_id, email) VALUES (v_uid, 'gowtham892522@gmail.com');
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
  UPDATE public.professional_snapshots SET user_id = v_uid WHERE user_id IS NULL;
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

-- 9. Seed Note:
-- Initial professional_snapshots rows are imported from the authoritative local
-- JSON backup after schema creation so deterministic UUIDs prevent duplicates.

-- Enable Realtime on professional_snapshots
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'professional_snapshots'
    ) THEN
      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.professional_snapshots;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END;
    END IF;
  END IF;
END;
$$;
