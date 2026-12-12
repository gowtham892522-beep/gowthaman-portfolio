-- ============================================================================
-- Migration 004: Resume Builder Upgrades & Detailed Education CGPA/Semester
-- ============================================================================

-- 1. Add CGPA label & Current Semester columns to education
ALTER TABLE public.education
  ADD COLUMN IF NOT EXISTS cgpa_label TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS current_semester TEXT DEFAULT '';

-- Update existing MBA and BBA records only if cgpa_label is not yet populated
-- so re-running migration 004 never overwrites Admin edits made in production.
UPDATE public.education
SET
  degree = 'Master of Business Administration',
  institution = 'Erode Sengunthar Engineering College',
  start_year = 2025,
  end_year = 2027,
  grade = '8.0',
  cgpa_label = 'Current CGPA',
  current_semester = 'Second Semester',
  status = 'Pursuing'
WHERE (degree ILIKE '%Master of Business Administration%' OR degree ILIKE '%MBA%')
  AND COALESCE(cgpa_label, '') = '';

UPDATE public.education
SET
  degree = 'Bachelor of Business Administration',
  institution = 'Don Bosco College, Yelagiri Hills',
  start_year = 2021,
  end_year = 2024,
  grade = '6.2',
  cgpa_label = 'Overall CGPA',
  current_semester = '',
  status = 'Completed'
WHERE (degree ILIKE '%Bachelor of Business Administration%' OR degree ILIKE '%BBA%')
  AND COALESCE(cgpa_label, '') = '';

-- 2. Upgrade resume_settings for template, colour style, photo toggle & A4 format
ALTER TABLE public.resume_settings
  DROP CONSTRAINT IF EXISTS resume_settings_template_name_check;

ALTER TABLE public.resume_settings
  ADD COLUMN IF NOT EXISTS color_style TEXT NOT NULL DEFAULT 'Original PPT Colours',
  ADD COLUMN IF NOT EXISTS custom_primary_color TEXT NOT NULL DEFAULT '#172554',
  ADD COLUMN IF NOT EXISTS custom_secondary_color TEXT NOT NULL DEFAULT '#0f766e',
  ADD COLUMN IF NOT EXISTS include_photo BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS resume_format TEXT NOT NULL DEFAULT 'PDF — A4';

UPDATE public.resume_settings
SET
  template_name = 'Original PPT Template',
  section_order = '["summary","experience","education","skills","projects","certificates","languages","contact"]'::jsonb,
  included_sections = '{"summary":true,"experience":true,"education":true,"skills":true,"projects":true,"certificates":true,"languages":true,"contact":true}'::jsonb
WHERE template_name IS NULL
  OR template_name NOT IN ('Original PPT Template', 'Corporate Classic', 'ATS Professional', 'Modern Corporate');

ALTER TABLE public.resume_settings
  ALTER COLUMN template_name SET DEFAULT 'Original PPT Template',
  ALTER COLUMN section_order SET DEFAULT '["summary","experience","education","skills","projects","certificates","languages","contact"]'::jsonb,
  ALTER COLUMN included_sections SET DEFAULT '{"summary":true,"experience":true,"education":true,"skills":true,"projects":true,"certificates":true,"languages":true,"contact":true}'::jsonb,
  ADD CONSTRAINT resume_settings_template_name_check
    CHECK (template_name IN ('Original PPT Template', 'Corporate Classic', 'ATS Professional', 'Modern Corporate'));

ALTER TABLE public.resume_settings
  DROP CONSTRAINT IF EXISTS resume_settings_color_style_check;

ALTER TABLE public.resume_settings
  ADD CONSTRAINT resume_settings_color_style_check
    CHECK (color_style IN ('Original PPT Colours', 'Navy Blue Professional', 'Royal Blue Corporate', 'Teal Professional', 'Black & White ATS', 'Custom Colours'));

ALTER TABLE public.resume_settings
  DROP CONSTRAINT IF EXISTS resume_settings_format_check;

ALTER TABLE public.resume_settings
  ADD CONSTRAINT resume_settings_format_check
    CHECK (resume_format IN ('PDF — A4', 'PDF — A4 Compact', 'Print Preview'));
