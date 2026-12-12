export type EmploymentType =
  | 'Full-time'
  | 'Part-time'
  | 'Internship'
  | 'Contract'
  | 'Freelance'
  | 'Apprenticeship'
  | 'Training'
  | 'Volunteer'
  | 'Other';

export const EMPLOYMENT_TYPES: EmploymentType[] = [
  'Full-time',
  'Part-time',
  'Internship',
  'Contract',
  'Freelance',
  'Apprenticeship',
  'Training',
  'Volunteer',
  'Other',
];

export type CareerStage = 'Student' | 'Fresher' | 'Experienced' | 'Professional';

export const CAREER_STAGES: CareerStage[] = [
  'Student',
  'Fresher',
  'Experienced',
  'Professional',
];

export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Expert',
];

export type LanguageProficiency =
  | 'Native / Bilingual'
  | 'Full Professional'
  | 'Professional Working'
  | 'Limited Working'
  | 'Elementary';

export const LANGUAGE_PROFICIENCIES: LanguageProficiency[] = [
  'Native / Bilingual',
  'Full Professional',
  'Professional Working',
  'Limited Working',
  'Elementary',
];

export type CategoryScope =
  | 'all'
  | 'experience'
  | 'project'
  | 'certificate'
  | 'skill'
  | 'education'
  | 'achievement'
  | 'custom';

export const CATEGORY_SCOPES: { value: CategoryScope; label: string }[] = [
  { value: 'all', label: 'All Modules' },
  { value: 'experience', label: 'Experience' },
  { value: 'project', label: 'Projects' },
  { value: 'certificate', label: 'Certificates' },
  { value: 'skill', label: 'Skills' },
  { value: 'education', label: 'Education' },
  { value: 'achievement', label: 'Achievements' },
  { value: 'custom', label: 'Custom Section' },
];

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export type PortfolioSectionKey =
  | 'about'
  | 'experience'
  | 'skills'
  | 'education'
  | 'projects'
  | 'certificates'
  | 'languages'
  | 'custom'
  | 'contact';

export type ResumeSectionKey =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certificates'
  | 'languages'
  | 'contact';

export type ResumeTemplateName =
  | 'Original PPT Template'
  | 'Corporate Classic'
  | 'ATS Professional'
  | 'Modern Corporate';

export type ResumeColorStyle =
  | 'Original PPT Colours'
  | 'Navy Blue Professional'
  | 'Royal Blue Corporate'
  | 'Teal Professional'
  | 'Black & White ATS'
  | 'Custom Colours';

export type ResumeFormat = 'PDF — A4' | 'PDF — A4 Compact' | 'Print Preview';

export interface SocialLinkItem {
  label: string;
  url: string;
}

export interface SupportingDocument {
  name: string;
  url: string;
  path: string;
}

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  slug: string;
  description: string;
  icon: string;
  colour: string;
  module_scope: CategoryScope;
  display_order: number;
  is_active: boolean;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  user_id: string | null;
  full_name: string;
  headline: string;
  avatar_url: string;
  avatar_path: string;
  email: string;
  phone: string;
  linkedin_url: string;
  github_url: string;
  website_url: string;
  location: string;
  summary: string;
  career_objective: string;
  about_heading: string;
  about_intro: string;
  about_text: string;
  about_paragraphs: string[];
  about_highlights: string[];
  career_info: string;
  social_links: SocialLinkItem[];
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface Experience {
  id: string;
  user_id: string | null;
  category_id: string | null;
  title: string;
  company_name: string;
  company_description: string;
  employment_type: EmploymentType;
  location: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
  responsibilities: string[];
  achievements: string[];
  skills_used: string[];
  supporting_documents: SupportingDocument[];
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Skill {
  id: string;
  user_id: string | null;
  category_id: string | null;
  name: string;
  proficiency_level: ProficiencyLevel;
  proficiency_percent: number;
  description: string;
  display_order: number;
  is_active: boolean;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Education {
  id: string;
  user_id: string | null;
  category_id: string | null;
  degree: string;
  institution: string;
  university: string;
  location: string;
  start_year: number;
  end_year: number | null;
  grade: string;
  cgpa_label: string;
  current_semester: string;
  description: string;
  status: 'Completed' | 'Pursuing' | 'Expected' | 'Discontinued';
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  user_id: string | null;
  category_id: string | null;
  title: string;
  description: string;
  objectives: string;
  responsibilities: string;
  role: string;
  duration: string;
  start_date: string | null;
  end_date: string | null;
  tools_used: string[];
  image_url: string;
  image_path: string;
  project_url: string;
  github_url: string;
  outcome: string;
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Certificate {
  id: string;
  user_id: string | null;
  category_id: string | null;
  title: string;
  issuing_organization: string;
  issue_date: string | null;
  completion_date: string | null;
  description: string;
  skills_acquired: string[];
  credential_id: string;
  credential_url: string;
  pdf_url: string;
  pdf_path: string;
  thumbnail_url: string;
  thumbnail_path: string;
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Language {
  id: string;
  user_id: string | null;
  name: string;
  proficiency: LanguageProficiency;
  notes: string;
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomContent {
  id: string;
  user_id: string | null;
  category_id: string;
  title: string;
  subtitle: string;
  organization: string;
  date_label: string;
  description: string;
  external_url: string;
  tags: string[];
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfessionalSnapshot {
  id: string;
  user_id: string | null;
  title: string;
  description: string;
  expanded_details: string;
  icon: string;
  accent_color: string;
  display_order: number;
  is_published: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CareerProfile {
  id: string;
  user_id: string | null;
  career_stage: CareerStage;
  professional_status: string;
  visible_sections: Record<PortfolioSectionKey, boolean>;
  section_order: PortfolioSectionKey[];
  updated_at: string;
}

export interface ResumeSettings {
  id: string;
  user_id: string | null;
  template_name: ResumeTemplateName;
  color_style: ResumeColorStyle;
  custom_primary_color: string;
  custom_secondary_color: string;
  include_photo: boolean;
  resume_format: ResumeFormat;
  section_order: ResumeSectionKey[];
  included_sections: Record<ResumeSectionKey, boolean>;
  custom_headline: string;
  custom_summary: string;
  published_pdf_url: string;
  published_pdf_path: string;
  last_generated_at: string | null;
  last_published_at: string | null;
  is_published: boolean;
  updated_at: string;
}

export interface SiteSettings {
  id: string;
  user_id: string | null;
  site_title: string;
  seo_description: string;
  seo_keywords: string[];
  og_image_url: string;
  contact_email: string;
  phone?: string;
  linkedin_url?: string;
  location?: string;
  social_links?: SocialLinkItem[];
  show_contact_form: boolean;
  show_category_directory?: boolean;
  show_resume_button?: boolean;
  footer_text: string;
  updated_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  message: string;
  notification_type: NotificationType;
  category: string;
  is_read: boolean;
  related_submission_id?: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  description: string;
  created_at: string;
}

export interface ContactSubmission {
  id: string;
  owner_user_id: string | null;
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  submitted_at: string;
  read_status: 'unread' | 'read';
  reply_status: 'pending' | 'replied' | 'archived';
  admin_notes: string;
}

export type ContactMessage = ContactSubmission;

export interface VisitorEvent {
  id: string;
  anonymous_visitor_id: string;
  page_path: string;
  section_name: string;
  device_category: 'Desktop' | 'Tablet' | 'Mobile' | 'Unknown';
  browser_category: 'Chrome' | 'Edge' | 'Firefox' | 'Safari' | 'Opera' | 'Other';
  referral_source: string;
  visited_at: string;
}

export type VisitorCleanupMode = 'custom_days' | 'custom_date' | 'delete_all';

export type VisitorCleanupExecutionType =
  | 'scheduled'
  | 'manual_retention'
  | VisitorCleanupMode;

export interface VisitorRetentionSettings {
  id: string;
  owner_user_id: string;
  retention_days: number;
  auto_cleanup_enabled: boolean;
  last_cleanup_at: string | null;
  last_cleanup_deleted_count: number;
  last_cleanup_type: VisitorCleanupExecutionType | null;
  updated_at: string;
}

export interface VisitorCleanupLog {
  id: string;
  owner_user_id: string | null;
  execution_type: VisitorCleanupExecutionType;
  deleted_count: number;
  retention_days_applied: number | null;
  cutoff_timestamp: string | null;
  criteria_description: string;
  executed_at: string;
}

export interface VisitorRetentionStatusSummary {
  settings: VisitorRetentionSettings;
  logs: VisitorCleanupLog[];
  cron_scheduled: boolean;
  cron_expression: string;
  next_scheduled_run_at: string | null;
}

export interface VisitorCleanupExecutionResult {
  deleted_count: number;
  execution_type: VisitorCleanupMode;
  criteria_description: string;
  executed_at: string;
}

export interface AdminSecuritySettings {
  id: string;
  owner_user_id: string;
  password_changed_at: string;
  next_password_due_at: string;
  renewal_status: 'active' | 'due_30d' | 'due_7d' | 'due_1d' | 'due_today' | 'overdue';
  last_reminder_sent_at: string | null;
  last_reminder_stage: '30d' | '7d' | '1d' | 'due' | 'overdue' | null;
  updated_at: string;
}

export interface NotificationPreferences {
  user_id: string;
  in_app_enabled: boolean;
  email_on_contact: boolean;
  email_on_password_renewal: boolean;
  notification_email: string;
  updated_at: string;
}

export interface ToastMessage {
  id: string;
  title?: string;
  message: string;
  type: NotificationType;
  durationMs: number;
}

export interface CategoryUsageSummary {
  experiences: number;
  skills: number;
  education: number;
  projects: number;
  certificates: number;
  custom_contents: number;
  total: number;
}

export interface DashboardStats {
  publishedCertificates: number;
  totalExperiences: number;
  totalProjects: number;
  totalSkills: number;
  totalEducation: number;
  totalCategories: number;
  publishedContent: number;
  draftContent: number;
  unreadNotifications: number;
  unreadMessages: number;
  totalContactEnquiries: number;
  totalVisits: number;
  todayVisits: number;
}

export interface PublicPortfolioData {
  profile: Profile | null;
  categories: Category[];
  experiences: Experience[];
  skills: Skill[];
  education: Education[];
  projects: Project[];
  certificates: Certificate[];
  languages: Language[];
  customContents: CustomContent[];
  snapshots: ProfessionalSnapshot[];
  careerProfile: CareerProfile | null;
  resumeSettings: ResumeSettings | null;
  siteSettings: SiteSettings | null;
}

export type AdminModuleKey =
  | 'dashboard'
  | 'profile'
  | 'about'
  | 'snapshots'
  | 'experience'
  | 'skills'
  | 'education'
  | 'projects'
  | 'certificates'
  | 'languages'
  | 'resume'
  | 'categories'
  | 'career'
  | 'visited'
  | 'enquiries'
  | 'notifications'
  | 'trash'
  | 'settings'
  | 'account';
