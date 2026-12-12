-- ============================================================================
-- Migration 003: Category Seed Data (Non-Duplicating Initial Setup)
-- ============================================================================
-- Authoritative Initial Data Strategy:
-- Portfolio content records (profile, experience, education, skills, projects,
-- certificates, languages, snapshots, career_profile, resume_settings, and
-- site_settings) are imported after schema creation from the validated local
-- JSON backup (e.g. via `npm run migrate:supabase` or Admin Account Settings)
-- so deterministic UUIDs match and zero duplicate records are created.
--
-- Only dynamic category taxonomy rows are seeded idempotently here via
-- `ON CONFLICT (slug) DO NOTHING`. Backup imports match existing categories by
-- `slug` before upserting content rows.

INSERT INTO public.categories (name, slug, description, icon, colour, module_scope, display_order, is_active, is_published)
VALUES
  ('Education', 'education', 'Academic degrees, coursework, and university qualifications.', 'GraduationCap', '#1e3a8a', 'education', 1, true, true),
  ('Experience', 'experience', 'Full-time, part-time, and professional employment roles.', 'Briefcase', '#2563eb', 'experience', 2, true, true),
  ('Internships', 'internships', 'Structured industry internships and practical placements.', 'Building2', '#0d9488', 'experience', 3, true, true),
  ('Certifications', 'certifications', 'Verified professional certifications and credentialed training.', 'Award', '#7c3aed', 'certificate', 4, true, true),
  ('Projects', 'projects', 'Applied case studies, analytical work, and portfolio projects.', 'FolderKanban', '#2563eb', 'project', 5, true, true),
  ('Skills', 'skills', 'Core domain, management, analytical, and technical competencies.', 'Sparkles', '#0d9488', 'skill', 6, true, true),
  ('Achievements', 'achievements', 'Honours, awards, recognitions, and measurable milestones.', 'Trophy', '#d97706', 'achievement', 7, true, true),
  ('Training', 'training', 'Workshops, bootcamps, and professional development programs.', 'BookOpen', '#7c3aed', 'custom', 8, true, true),
  ('Volunteering', 'volunteering', 'Community leadership, outreach, and pro-bono contributions.', 'HeartHandshake', '#e11d48', 'custom', 9, true, true),
  ('Publications', 'publications', 'Articles, research papers, whitepapers, and written works.', 'FileText', '#0f172a', 'custom', 10, true, true),
  ('Human Resources', 'human-resources', 'Talent acquisition, HR operations, employee relations, and compliance.', 'Users', '#2563eb', 'skill', 11, true, true),
  ('Management', 'management', 'People leadership, operations planning, and stakeholder coordination.', 'Target', '#1e3a8a', 'skill', 12, true, true),
  ('Business Analytics', 'business-analytics', 'Data interpretation, HR metrics, reporting, and KPI dashboards.', 'BarChart3', '#0d9488', 'skill', 13, true, true),
  ('Finance', 'finance', 'Financial management, managerial accounting, and cash-flow forecasting.', 'Layers', '#d97706', 'skill', 14, true, true),
  ('Software and Tools', 'software-and-tools', 'HRMS platforms, productivity suites, and analytical tools.', 'Laptop', '#7c3aed', 'skill', 15, true, true),
  ('Communication', 'communication', 'Written, verbal, presentation, and cross-functional communication.', 'MessageSquare', '#e11d48', 'skill', 16, true, true)
ON CONFLICT (slug) DO NOTHING;
