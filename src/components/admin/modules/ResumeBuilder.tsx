import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  Eye,
  FileText,
  Globe,
  Save,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import {
  RESUME_FONT_DISCLOSURE,
  generateResumePdfBlobAsync,
  triggerBlobDownload,
} from '../../../lib/resumePdf';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminUpdateRow,
  deleteStorageFile,
  logActivity,
  uploadStorageFile,
} from '../../../services/portfolioService';
import type {
  AdminModuleKey,
  Certificate,
  Education,
  Experience,
  Language,
  Profile,
  Project,
  ResumeColorStyle,
  ResumeFormat,
  ResumeSectionKey,
  ResumeSettings,
  ResumeTemplateName,
  Skill,
} from '../../../types/portfolio';
import { ResumeSheetPreview } from '../../common/ResumeSheetPreview';

interface ResumeBuilderProps {
  onNavigate?: (module: AdminModuleKey) => void;
}

const DEFAULT_RESUME_ORDER: ResumeSectionKey[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certificates',
  'languages',
  'contact',
];

const DEFAULT_INCLUDED: Record<ResumeSectionKey, boolean> = {
  summary: true,
  experience: true,
  education: true,
  skills: true,
  projects: true,
  certificates: true,
  languages: true,
  contact: true,
};

const RESUME_SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Core Skills & Tools',
  projects: 'Projects',
  certificates: 'Certifications',
  languages: 'Languages',
  contact: 'Contact Information',
};

const TEMPLATES: ResumeTemplateName[] = [
  'Original PPT Template',
  'Corporate Classic',
  'ATS Professional',
  'Modern Corporate',
];

const COLOR_STYLES: ResumeColorStyle[] = [
  'Original PPT Colours',
  'Navy Blue Professional',
  'Royal Blue Corporate',
  'Teal Professional',
  'Black & White ATS',
  'Custom Colours',
];

const FORMATS: ResumeFormat[] = ['PDF — A4', 'PDF — A4 Compact', 'Print Preview'];

export function ResumeBuilder({ onNavigate }: ResumeBuilderProps) {
  const { user } = useAuth();
  const { notify } = useNotifications();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [education, setEducation] = useState<Education[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);

  const [settingsId, setSettingsId] = useState<string | undefined>();
  const [templateName, setTemplateName] = useState<ResumeTemplateName>('Original PPT Template');
  const [colorStyle, setColorStyle] = useState<ResumeColorStyle>('Original PPT Colours');
  const [customPrimary, setCustomPrimary] = useState('#172554');
  const [customSecondary, setCustomSecondary] = useState('#0f766e');
  const [includePhoto, setIncludePhoto] = useState(true);
  const [resumeFormat, setResumeFormat] = useState<ResumeFormat>('PDF — A4');
  const [sectionOrder, setSectionOrder] = useState<ResumeSectionKey[]>(DEFAULT_RESUME_ORDER);
  const [includedSections, setIncludedSections] =
    useState<Record<ResumeSectionKey, boolean>>(DEFAULT_INCLUDED);
  const [customHeadline, setCustomHeadline] = useState('');
  const [customSummary, setCustomSummary] = useState('');
  const [publishedPdfUrl, setPublishedPdfUrl] = useState('');
  const [publishedPdfPath, setPublishedPdfPath] = useState('');
  const [isPublished, setIsPublished] = useState(false);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [generatedBlob, setGeneratedBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        profRows,
        expRows,
        eduRows,
        skillRows,
        projRows,
        certRows,
        langRows,
        resRows,
      ] = await Promise.all([
        adminFetchTable<Profile>('profiles', 'created_at', true),
        adminFetchTable<Experience>('experiences', 'display_order', true),
        adminFetchTable<Education>('education', 'display_order', true),
        adminFetchTable<Skill>('skills', 'display_order', true),
        adminFetchTable<Project>('projects', 'display_order', true),
        adminFetchTable<Certificate>('certificates', 'display_order', true),
        adminFetchTable<Language>('languages', 'display_order', true),
        adminFetchTable<ResumeSettings>('resume_settings', 'updated_at', false),
      ]);

      setProfile(profRows[0] ?? null);
      setExperiences(expRows.filter((e) => e.is_published));
      setEducation(eduRows.filter((e) => e.is_published));
      setSkills(skillRows.filter((s) => s.is_published));
      setProjects(projRows.filter((p) => p.is_published));
      setCertificates(certRows.filter((c) => c.is_published));
      setLanguages(langRows.filter((l) => l.is_published));

      if (resRows[0]) {
        const s = resRows[0];
        setSettingsId(s.id);
        setTemplateName(
          TEMPLATES.includes(s.template_name) ? s.template_name : 'Original PPT Template'
        );
        setColorStyle(
          COLOR_STYLES.includes(s.color_style) ? s.color_style : 'Original PPT Colours'
        );
        setCustomPrimary(s.custom_primary_color || '#172554');
        setCustomSecondary(s.custom_secondary_color || '#0f766e');
        setIncludePhoto(s.include_photo ?? true);
        setResumeFormat(FORMATS.includes(s.resume_format) ? s.resume_format : 'PDF — A4');
        setSectionOrder(s.section_order?.length ? s.section_order : DEFAULT_RESUME_ORDER);
        setIncludedSections({ ...DEFAULT_INCLUDED, ...(s.included_sections || {}) });
        setCustomHeadline(s.custom_headline || '');
        setCustomSummary(s.custom_summary || '');
        setPublishedPdfUrl(s.published_pdf_url || '');
        setPublishedPdfPath(s.published_pdf_path || '');
        setIsPublished(s.is_published);
      }
      setHasUnsavedChanges(false);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const currentSettingsObj = (): ResumeSettings => ({
    id: settingsId || '',
    user_id: user?.id || null,
    template_name: templateName,
    color_style: colorStyle,
    custom_primary_color: customPrimary,
    custom_secondary_color: customSecondary,
    include_photo: includePhoto,
    resume_format: resumeFormat,
    section_order: sectionOrder,
    included_sections: includedSections,
    custom_headline: customHeadline,
    custom_summary: customSummary,
    published_pdf_url: publishedPdfUrl,
    published_pdf_path: publishedPdfPath,
    last_generated_at: new Date().toISOString(),
    last_published_at: null,
    is_published: isPublished,
    updated_at: new Date().toISOString(),
  });

  const buildPdfBlob = async (): Promise<Blob> =>
    generateResumePdfBlobAsync({
      profile,
      experiences,
      education,
      skills,
      projects,
      certificates,
      languages,
      settings: currentSettingsObj(),
    });

  const persistResumeSettings = async (extra: Partial<ResumeSettings>) => {
    if (!user?.id) return;
    const payload = {
      user_id: user.id,
      template_name: templateName,
      color_style: colorStyle,
      custom_primary_color: customPrimary,
      custom_secondary_color: customSecondary,
      include_photo: includePhoto,
      resume_format: resumeFormat,
      section_order: sectionOrder,
      included_sections: includedSections,
      custom_headline: customHeadline.trim(),
      custom_summary: customSummary.trim(),
      published_pdf_url: extra.published_pdf_url ?? publishedPdfUrl,
      published_pdf_path: extra.published_pdf_path ?? publishedPdfPath,
      last_generated_at: extra.last_generated_at ?? new Date().toISOString(),
      last_published_at: extra.last_published_at,
      is_published: extra.is_published ?? isPublished,
    };

    if (settingsId) {
      await adminUpdateRow('resume_settings', settingsId, payload);
    } else {
      const created = await adminInsertRow<ResumeSettings>('resume_settings', payload);
      setSettingsId(created.id);
    }
    setHasUnsavedChanges(false);
  };

  const handleSaveSettings = async () => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await persistResumeSettings({});
      await logActivity(user.id, 'update', 'resume', 'Saved resume builder settings');
      await notify({
        type: 'success',
        message: 'Resume updated successfully!',
        category: 'resume',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setBusy(false);
    }
  };

  const warnIfUnsaved = async (): Promise<boolean> => {
    if (!hasUnsavedChanges) return true;
    await notify({
      type: 'warning',
      title: 'Unsaved Resume Settings',
      message: 'Please click "Save Resume Settings" first so your PDF reflects saved settings.',
    });
    return false;
  };

  const handlePreviewPdf = async () => {
    setBusy(true);
    try {
      const blob = await buildPdfBlob();
      setGeneratedBlob(blob);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!user?.id) return;
    if (!(await warnIfUnsaved())) return;
    setBusy(true);
    try {
      const blob = await buildPdfBlob();
      setGeneratedBlob(blob);
      await persistResumeSettings({ last_generated_at: new Date().toISOString() });
      await logActivity(user.id, 'generate', 'resume', `Generated resume (${templateName})`);
      await notify({
        type: 'success',
        title: 'Resume Generated',
        message: 'Resume generated successfully!',
        category: 'resume',
        persistToDatabase: true,
        userId: user.id,
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCurrent = async () => {
    if (hasUnsavedChanges) {
      await notify({
        type: 'warning',
        message: 'Downloading preview with unsaved settings — remember to save settings before publishing.',
      });
    }
    const blob = generatedBlob || (await buildPdfBlob());
    const ownerSlug = (profile?.full_name || 'Gowthaman_D').replace(/\s+/g, '_');
    triggerBlobDownload(blob, `${ownerSlug}_Resume.pdf`);
  };

  const handlePublishResume = async () => {
    if (!user?.id) return;
    if (!(await warnIfUnsaved())) return;
    setBusy(true);
    try {
      const blob = await buildPdfBlob();
      setGeneratedBlob(blob);
      const ownerSlug = (profile?.full_name || 'Gowthaman_D').replace(/\s+/g, '_');
      const file = new File([blob], `${ownerSlug}_Resume.pdf`, { type: 'application/pdf' });

      const { publicUrl, path } = await uploadStorageFile('resumes', user.id, file, 'pdf');
      if (publishedPdfPath) {
        await deleteStorageFile('resumes', publishedPdfPath);
      }

      const nowIso = new Date().toISOString();
      await persistResumeSettings({
        published_pdf_url: publicUrl,
        published_pdf_path: path,
        last_generated_at: nowIso,
        last_published_at: nowIso,
        is_published: true,
      });

      setPublishedPdfUrl(publicUrl);
      setPublishedPdfPath(path);
      setIsPublished(true);

      await logActivity(user.id, 'publish', 'resume', 'Published updated resume PDF to public portfolio');
      await notify({
        type: 'success',
        title: 'Resume Published',
        message: 'Resume published successfully!',
        category: 'resume',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        title: 'Publish Failed',
        message: err instanceof Error ? err.message : 'Upload failed. Please try again.',
        category: 'resume',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setBusy(false);
    }
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSectionOrder(next);
    setHasUnsavedChanges(true);
  };

  if (loading) return <div className="card">Loading resume builder...</div>;

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Resume Management & Live Builder</h2>
          <p className="muted">
            Builds a selectable-text A4 PDF directly from your published Supabase portfolio data.
          </p>
        </div>
        <span className={`status-pill ${isPublished ? 'is-published' : 'is-draft'}`}>
          {isPublished ? 'Published Live' : 'Draft / Not Published'}
        </span>
      </div>

      {onNavigate && (
        <div className="card quick-edit-strip">
          <span className="muted-sm">
            <strong>Edit Resume Content:</strong>
          </span>
          <div className="quick-edit-links">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('profile')}>
              <Edit3 size={13} /> Profile & Photo
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('about')}>
              <Edit3 size={13} /> Summary & Objective
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('education')}>
              <Edit3 size={13} /> Education & CGPA
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('experience')}>
              <Edit3 size={13} /> Experience
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('skills')}>
              <Edit3 size={13} /> Skills
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('projects')}>
              <Edit3 size={13} /> Projects
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('certificates')}>
              <Edit3 size={13} /> Certifications
            </button>
          </div>
        </div>
      )}

      {hasUnsavedChanges && (
        <div className="inline-banner banner-warning">
          <AlertTriangle size={16} />
          <span>You have unsaved resume settings. Save Resume Settings before generating or publishing.</span>
        </div>
      )}

      <div className="resume-builder-grid">
        <div className="card form-card">
          <h3>Template, Colour & Layout Settings</h3>

          <div className="form-row-2">
            <div className="form-field">
              <label>Default Resume Template</label>
              <select
                value={templateName}
                onChange={(e) => {
                  setTemplateName(e.target.value as ResumeTemplateName);
                  setHasUnsavedChanges(true);
                }}
              >
                {TEMPLATES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>Default Colour Style</label>
              <select
                value={colorStyle}
                onChange={(e) => {
                  setColorStyle(e.target.value as ResumeColorStyle);
                  setHasUnsavedChanges(true);
                }}
              >
                {COLOR_STYLES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {colorStyle === 'Custom Colours' && (
            <div className="form-row-2">
              <div className="form-field">
                <label>Primary Colour</label>
                <input
                  type="color"
                  value={customPrimary}
                  onChange={(e) => {
                    setCustomPrimary(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
              <div className="form-field">
                <label>Secondary Colour</label>
                <input
                  type="color"
                  value={customSecondary}
                  onChange={(e) => {
                    setCustomSecondary(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
            </div>
          )}

          <div className="form-row-2">
            <div className="form-field">
              <label>Default Resume Format</label>
              <select
                value={resumeFormat}
                onChange={(e) => {
                  setResumeFormat(e.target.value as ResumeFormat);
                  setHasUnsavedChanges(true);
                }}
              >
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field checkbox-align">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={includePhoto}
                  onChange={(e) => {
                    setIncludePhoto(e.target.checked);
                    setHasUnsavedChanges(true);
                  }}
                />
                <span>Include Profile Photograph by Default</span>
              </label>
            </div>
          </div>

          <div className="form-field">
            <label>Headline Override (Optional)</label>
            <input
              type="text"
              value={customHeadline}
              onChange={(e) => {
                setCustomHeadline(e.target.value);
                setHasUnsavedChanges(true);
              }}
              placeholder={profile?.headline || 'Uses published profile headline by default'}
            />
          </div>

          <div className="form-field">
            <label>Summary Override (Optional)</label>
            <textarea
              rows={3}
              value={customSummary}
              onChange={(e) => {
                setCustomSummary(e.target.value);
                setHasUnsavedChanges(true);
              }}
              placeholder={profile?.summary || 'Uses published profile summary by default'}
            />
          </div>

          <div className="form-field">
            <label>Section Order & Inclusion</label>
            <div className="section-order-list">
              {sectionOrder.map((key, idx) => (
                <div key={key} className="section-order-row">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={includedSections[key] ?? true}
                      onChange={(e) => {
                        setIncludedSections((prev) => ({ ...prev, [key]: e.target.checked }));
                        setHasUnsavedChanges(true);
                      }}
                    />
                    <span>{RESUME_SECTION_LABELS[key] || key}</span>
                  </label>
                  <div className="admin-item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveSection(idx, -1)}
                      disabled={idx === 0}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveSection(idx, 1)}
                      disabled={idx === sectionOrder.length - 1}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="muted-sm">{RESUME_FONT_DISCLOSURE}</p>

          <div className="form-actions-bar">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void handleSaveSettings()}
            >
              <Save size={15} />
              <span>Save Resume Settings</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void handlePreviewPdf()}
            >
              <Eye size={15} />
              <span>Preview PDF</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void handleGeneratePdf()}
            >
              <Sparkles size={15} />
              <span>Generate PDF</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void handleDownloadCurrent()}
            >
              <Download size={15} />
              <span>Download Current Version</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void handlePublishResume()}
            >
              <Globe size={15} />
              <span>Publish Resume</span>
            </button>
          </div>

          {publishedPdfUrl && (
            <div className="inline-banner banner-success" style={{ marginTop: '0.75rem' }}>
              <FileText size={16} />
              <span>Latest published resume PDF is live.</span>
              <a
                href={publishedPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <Eye size={14} />
                <span>Open Live PDF</span>
              </a>
            </div>
          )}
        </div>

        <div className="card">
          <ResumeSheetPreview
            profile={profile}
            experiences={experiences}
            education={education}
            skills={skills}
            projects={projects}
            certificates={certificates}
            languages={languages}
            settings={currentSettingsObj()}
          />
        </div>
      </div>
    </div>
  );
}
