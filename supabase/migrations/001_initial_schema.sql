-- ============================================================================
-- Gowthaman D Professional Portfolio & Dynamic Admin CMS
-- Migration 001: Core Schema, Foreign Keys, Indexes, Triggers, RLS & Realtime
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Admin Ownership Registry (Protects Admin CMS even if auth signups exist)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_owners (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admin_owners_fixed_email_check CHECK (lower(email) = 'gowtham892522@gmail.com')
);

ALTER TABLE public.admin_owners ENABLE ROW LEVEL SECURITY;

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

DROP POLICY IF EXISTS "Admin can read own owner record" ON public.admin_owners;
CREATE POLICY "Admin can read own owner record"
  ON public.admin_owners
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Categories Table (Fully Dynamic)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Folder',
  colour TEXT NOT NULL DEFAULT '#2563eb',
  module_scope TEXT NOT NULL DEFAULT 'all'
    CHECK (module_scope IN ('all', 'experience', 'project', 'certificate', 'skill', 'education', 'achievement', 'custom')),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_categories_user_id ON public.categories(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_active_pub ON public.categories(is_active, is_published, display_order);
CREATE INDEX IF NOT EXISTS idx_categories_scope ON public.categories(module_scope);

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active published categories" ON public.categories;
CREATE POLICY "Public can read active published categories"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true AND is_published = true);

DROP POLICY IF EXISTS "Admin can manage categories" ON public.categories;
CREATE POLICY "Admin can manage categories"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 3. Profiles Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Gowthaman D',
  headline TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  avatar_path TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  linkedin_url TEXT DEFAULT '',
  github_url TEXT DEFAULT '',
  website_url TEXT DEFAULT '',
  location TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  career_objective TEXT DEFAULT '',
  about_text TEXT DEFAULT '',
  about_highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published profiles" ON public.profiles;
CREATE POLICY "Public can read published profiles"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage profiles" ON public.profiles;
CREATE POLICY "Admin can manage profiles"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 4. Experiences Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  company_name TEXT NOT NULL CHECK (char_length(trim(company_name)) > 0),
  company_description TEXT DEFAULT '',
  employment_type TEXT NOT NULL DEFAULT 'Full-time'
    CHECK (employment_type IN ('Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance', 'Apprenticeship', 'Training', 'Volunteer', 'Other')),
  location TEXT DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT false,
  description TEXT DEFAULT '',
  responsibilities TEXT[] NOT NULL DEFAULT '{}',
  achievements TEXT[] NOT NULL DEFAULT '{}',
  skills_used TEXT[] NOT NULL DEFAULT '{}',
  supporting_documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_experiences_user_id ON public.experiences(user_id);
CREATE INDEX IF NOT EXISTS idx_experiences_category_id ON public.experiences(category_id);
CREATE INDEX IF NOT EXISTS idx_experiences_pub_order ON public.experiences(is_published, display_order);

DROP TRIGGER IF EXISTS trg_experiences_updated_at ON public.experiences;
CREATE TRIGGER trg_experiences_updated_at
  BEFORE UPDATE ON public.experiences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published experiences" ON public.experiences;
CREATE POLICY "Public can read published experiences"
  ON public.experiences
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage experiences" ON public.experiences;
CREATE POLICY "Admin can manage experiences"
  ON public.experiences
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 5. Skills Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  proficiency_level TEXT NOT NULL DEFAULT 'Intermediate'
    CHECK (proficiency_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
  proficiency_percent INTEGER NOT NULL DEFAULT 75 CHECK (proficiency_percent BETWEEN 1 AND 100),
  description TEXT DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_skills_user_id ON public.skills(user_id);
CREATE INDEX IF NOT EXISTS idx_skills_category_id ON public.skills(category_id);
CREATE INDEX IF NOT EXISTS idx_skills_pub_order ON public.skills(is_published, display_order);

DROP TRIGGER IF EXISTS trg_skills_updated_at ON public.skills;
CREATE TRIGGER trg_skills_updated_at
  BEFORE UPDATE ON public.skills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published skills" ON public.skills;
CREATE POLICY "Public can read published skills"
  ON public.skills
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage skills" ON public.skills;
CREATE POLICY "Admin can manage skills"
  ON public.skills
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6. Education Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.education (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  degree TEXT NOT NULL CHECK (char_length(trim(degree)) > 0),
  institution TEXT NOT NULL CHECK (char_length(trim(institution)) > 0),
  university TEXT DEFAULT '',
  location TEXT DEFAULT '',
  start_year INTEGER NOT NULL,
  end_year INTEGER,
  grade TEXT DEFAULT '',
  cgpa_label TEXT DEFAULT '',
  current_semester TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Completed'
    CHECK (status IN ('Completed', 'Pursuing', 'Expected', 'Discontinued')),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_education_user_id ON public.education(user_id);
CREATE INDEX IF NOT EXISTS idx_education_category_id ON public.education(category_id);
CREATE INDEX IF NOT EXISTS idx_education_pub_order ON public.education(is_published, display_order);

DROP TRIGGER IF EXISTS trg_education_updated_at ON public.education;
CREATE TRIGGER trg_education_updated_at
  BEFORE UPDATE ON public.education
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.education ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published education" ON public.education;
CREATE POLICY "Public can read published education"
  ON public.education
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage education" ON public.education;
CREATE POLICY "Admin can manage education"
  ON public.education
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 7. Projects Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT DEFAULT '',
  objectives TEXT DEFAULT '',
  responsibilities TEXT DEFAULT '',
  start_date DATE,
  end_date DATE,
  tools_used TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT DEFAULT '',
  image_path TEXT DEFAULT '',
  project_url TEXT DEFAULT '',
  github_url TEXT DEFAULT '',
  outcome TEXT DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_category_id ON public.projects(category_id);
CREATE INDEX IF NOT EXISTS idx_projects_pub_order ON public.projects(is_published, display_order);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published projects" ON public.projects;
CREATE POLICY "Public can read published projects"
  ON public.projects
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage projects" ON public.projects;
CREATE POLICY "Admin can manage projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 8. Certificates Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  issuing_organization TEXT NOT NULL CHECK (char_length(trim(issuing_organization)) > 0),
  issue_date DATE,
  completion_date DATE,
  description TEXT DEFAULT '',
  skills_acquired TEXT[] NOT NULL DEFAULT '{}',
  credential_id TEXT DEFAULT '',
  credential_url TEXT DEFAULT '',
  pdf_url TEXT DEFAULT '',
  pdf_path TEXT DEFAULT '',
  thumbnail_url TEXT DEFAULT '',
  thumbnail_path TEXT DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_certificates_user_id ON public.certificates(user_id);
CREATE INDEX IF NOT EXISTS idx_certificates_category_id ON public.certificates(category_id);
CREATE INDEX IF NOT EXISTS idx_certificates_pub_order ON public.certificates(is_published, display_order);

DROP TRIGGER IF EXISTS trg_certificates_updated_at ON public.certificates;
CREATE TRIGGER trg_certificates_updated_at
  BEFORE UPDATE ON public.certificates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published certificates" ON public.certificates;
CREATE POLICY "Public can read published certificates"
  ON public.certificates
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage certificates" ON public.certificates;
CREATE POLICY "Admin can manage certificates"
  ON public.certificates
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 9. Languages Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.languages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  proficiency TEXT NOT NULL DEFAULT 'Professional Working'
    CHECK (proficiency IN ('Native / Bilingual', 'Full Professional', 'Professional Working', 'Limited Working', 'Elementary')),
  notes TEXT DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_languages_user_id ON public.languages(user_id);

DROP TRIGGER IF EXISTS trg_languages_updated_at ON public.languages;
CREATE TRIGGER trg_languages_updated_at
  BEFORE UPDATE ON public.languages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published languages" ON public.languages;
CREATE POLICY "Public can read published languages"
  ON public.languages
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage languages" ON public.languages;
CREATE POLICY "Admin can manage languages"
  ON public.languages
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 10. Custom Contents Table (Dynamic Items for Any Custom Category)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.custom_contents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  subtitle TEXT DEFAULT '',
  organization TEXT DEFAULT '',
  date_label TEXT DEFAULT '',
  description TEXT DEFAULT '',
  external_url TEXT DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_contents_user_id ON public.custom_contents(user_id);
CREATE INDEX IF NOT EXISTS idx_custom_contents_category_id ON public.custom_contents(category_id);
CREATE INDEX IF NOT EXISTS idx_custom_contents_pub_order ON public.custom_contents(is_published, display_order);

DROP TRIGGER IF EXISTS trg_custom_contents_updated_at ON public.custom_contents;
CREATE TRIGGER trg_custom_contents_updated_at
  BEFORE UPDATE ON public.custom_contents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.custom_contents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published custom contents" ON public.custom_contents;
CREATE POLICY "Public can read published custom contents"
  ON public.custom_contents
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage custom contents" ON public.custom_contents;
CREATE POLICY "Admin can manage custom contents"
  ON public.custom_contents
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 11. Career Profiles Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.career_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  career_stage TEXT NOT NULL DEFAULT 'Fresher'
    CHECK (career_stage IN ('Student', 'Fresher', 'Experienced', 'Professional')),
  professional_status TEXT NOT NULL DEFAULT 'Open to Opportunities',
  visible_sections JSONB NOT NULL DEFAULT '{"about":true,"experience":true,"skills":true,"education":true,"projects":true,"certificates":true,"languages":true,"custom":true,"contact":true}'::jsonb,
  section_order JSONB NOT NULL DEFAULT '["about","experience","skills","education","projects","certificates","languages","custom","contact"]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_career_profiles_user_id ON public.career_profiles(user_id);

DROP TRIGGER IF EXISTS trg_career_profiles_updated_at ON public.career_profiles;
CREATE TRIGGER trg_career_profiles_updated_at
  BEFORE UPDATE ON public.career_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.career_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read career profile" ON public.career_profiles;
CREATE POLICY "Public can read career profile"
  ON public.career_profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can manage career profile" ON public.career_profiles;
CREATE POLICY "Admin can manage career profile"
  ON public.career_profiles
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 12. Resume Settings Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resume_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  template_name TEXT NOT NULL DEFAULT 'Executive Classic'
    CHECK (template_name IN ('Executive Classic', 'Modern Minimal', 'Compact ATS')),
  section_order JSONB NOT NULL DEFAULT '["summary","experience","education","skills","projects","certificates","languages"]'::jsonb,
  included_sections JSONB NOT NULL DEFAULT '{"summary":true,"experience":true,"education":true,"skills":true,"projects":true,"certificates":true,"languages":true}'::jsonb,
  custom_headline TEXT DEFAULT '',
  custom_summary TEXT DEFAULT '',
  published_pdf_url TEXT DEFAULT '',
  published_pdf_path TEXT DEFAULT '',
  last_generated_at TIMESTAMPTZ,
  last_published_at TIMESTAMPTZ,
  is_published BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resume_settings_user_id ON public.resume_settings(user_id);

DROP TRIGGER IF EXISTS trg_resume_settings_updated_at ON public.resume_settings;
CREATE TRIGGER trg_resume_settings_updated_at
  BEFORE UPDATE ON public.resume_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.resume_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published resume settings" ON public.resume_settings;
CREATE POLICY "Public can read published resume settings"
  ON public.resume_settings
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Admin can manage resume settings" ON public.resume_settings;
CREATE POLICY "Admin can manage resume settings"
  ON public.resume_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 13. Site Settings Table (SEO & Public Website Configuration)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  site_title TEXT NOT NULL DEFAULT 'Gowthaman D | Professional Portfolio',
  seo_description TEXT DEFAULT 'Professional Portfolio of Gowthaman D — Experience, Projects, Skills, Education, and Verified Certificates.',
  seo_keywords TEXT[] NOT NULL DEFAULT ARRAY['Gowthaman D', 'Portfolio', 'HR', 'Management', 'Resume'],
  og_image_url TEXT DEFAULT '',
  contact_email TEXT DEFAULT '',
  show_contact_form BOOLEAN NOT NULL DEFAULT true,
  footer_text TEXT DEFAULT '© Gowthaman D. All rights reserved.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_settings_user_id ON public.site_settings(user_id);

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read site settings" ON public.site_settings;
CREATE POLICY "Public can read site settings"
  ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can manage site settings" ON public.site_settings;
CREATE POLICY "Admin can manage site settings"
  ON public.site_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND (user_id = auth.uid() OR user_id IS NULL))
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 14. Notifications Table (STRICTLY ADMIN-ONLY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'info'
    CHECK (notification_type IN ('success', 'error', 'warning', 'info')),
  category TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only owner can access notifications" ON public.notifications;
CREATE POLICY "Only owner can access notifications"
  ON public.notifications
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND user_id = auth.uid())
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 15. Activity Logs Table (STRICTLY ADMIN-ONLY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created ON public.activity_logs(user_id, created_at DESC);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only owner can access activity logs" ON public.activity_logs;
CREATE POLICY "Only owner can access activity logs"
  ON public.activity_logs
  FOR ALL
  TO authenticated
  USING (public.is_admin() AND user_id = auth.uid())
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 16. Contact Messages Table (Public Insert Only, Admin Read/Manage)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL CHECK (char_length(trim(sender_name)) > 0),
  sender_email TEXT NOT NULL CHECK (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) > 0),
  message TEXT NOT NULL CHECK (char_length(trim(message)) > 0),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created ON public.contact_messages(created_at DESC);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can submit contact message" ON public.contact_messages;
CREATE POLICY "Public can submit contact message"
  ON public.contact_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(sender_name)) BETWEEN 1 AND 120
    AND char_length(trim(subject)) BETWEEN 1 AND 200
    AND char_length(trim(message)) BETWEEN 1 AND 4000
  );

DROP POLICY IF EXISTS "Only admin can read or manage contact messages" ON public.contact_messages;
CREATE POLICY "Only admin can read or manage contact messages"
  ON public.contact_messages
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Only admin can update contact messages" ON public.contact_messages;
CREATE POLICY "Only admin can update contact messages"
  ON public.contact_messages
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Only admin can delete contact messages" ON public.contact_messages;
CREATE POLICY "Only admin can delete contact messages"
  ON public.contact_messages
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 17. First-Owner Bootstrap RPC
-- Claims initial ownership ONLY if admin_owners is currently empty, and binds
-- unowned seed rows to that owner. Once an admin exists, rejects all others.
-- ----------------------------------------------------------------------------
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

  IF EXISTS (SELECT 1 FROM public.admin_owners WHERE user_id = v_uid) THEN
    RETURN TRUE;
  END IF;

  -- Reject any new ownership claim if admin_owners already contains any record;
  -- never delete or replace an existing owner row.
  SELECT COUNT(*) INTO v_count FROM public.admin_owners;
  IF v_count > 0 THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.admin_owners (user_id, email)
  VALUES (v_uid, 'gowtham892522@gmail.com');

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
  UPDATE public.contact_messages SET owner_user_id = v_uid WHERE owner_user_id IS NULL;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_admin_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bootstrap_admin_owner() TO authenticated;

-- ----------------------------------------------------------------------------
-- 18. Supabase Realtime Publication
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'categories',
    'profiles',
    'experiences',
    'skills',
    'education',
    'projects',
    'certificates',
    'languages',
    'custom_contents',
    'career_profiles',
    'resume_settings',
    'site_settings',
    'notifications'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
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
