import { useEffect, useState } from 'react';
import { Download, Eye, EyeOff, Printer, X } from 'lucide-react';
import type {
  PublicPortfolioData,
  ResumeColorStyle,
  ResumeFormat,
  ResumeSectionKey,
  ResumeSettings,
} from '../../types/portfolio';
import { ResumeSheetPreview } from '../common/ResumeSheetPreview';

export interface ResumeDownloadSelection {
  includePhoto: boolean;
  colorStyle: ResumeColorStyle;
  customPrimary: string;
  customSecondary: string;
  format: ResumeFormat;
  includedSections: Record<ResumeSectionKey, boolean>;
}

interface ResumeDownloadModalProps {
  open: boolean;
  data: PublicPortfolioData;
  busy: boolean;
  onClose: () => void;
  onDownload: (selection: ResumeDownloadSelection) => Promise<void>;
}

const COLOR_STYLES: ResumeColorStyle[] = [
  'Original PPT Colours',
  'Navy Blue Professional',
  'Royal Blue Corporate',
  'Teal Professional',
  'Black & White ATS',
  'Custom Colours',
];

const RESUME_FORMATS: ResumeFormat[] = ['PDF — A4', 'PDF — A4 Compact', 'Print Preview'];

const CONTENT_SECTIONS: { key: ResumeSectionKey; label: string }[] = [
  { key: 'summary', label: 'Professional Summary' },
  { key: 'experience', label: 'Experience' },
  { key: 'education', label: 'Education' },
  { key: 'skills', label: 'Skills' },
  { key: 'projects', label: 'Projects' },
  { key: 'certificates', label: 'Certifications' },
  { key: 'languages', label: 'Languages' },
  { key: 'contact', label: 'Contact Information' },
];

const FALLBACK_INCLUDED: Record<ResumeSectionKey, boolean> = {
  summary: true,
  experience: true,
  education: true,
  skills: true,
  projects: true,
  certificates: true,
  languages: true,
  contact: true,
};

export function ResumeDownloadModal({
  open,
  data,
  busy,
  onClose,
  onDownload,
}: ResumeDownloadModalProps) {
  const rs = data.resumeSettings;
  const [includePhoto, setIncludePhoto] = useState(true);
  const [colorStyle, setColorStyle] = useState<ResumeColorStyle>('Original PPT Colours');
  const [customPrimary, setCustomPrimary] = useState('#172554');
  const [customSecondary, setCustomSecondary] = useState('#0f766e');
  const [format, setFormat] = useState<ResumeFormat>('PDF — A4');
  const [includedSections, setIncludedSections] =
    useState<Record<ResumeSectionKey, boolean>>(FALLBACK_INCLUDED);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (open && rs) {
      setIncludePhoto(rs.include_photo ?? true);
      setColorStyle(rs.color_style ?? 'Original PPT Colours');
      setCustomPrimary(rs.custom_primary_color || '#172554');
      setCustomSecondary(rs.custom_secondary_color || '#0f766e');
      setFormat(rs.resume_format ?? 'PDF — A4');
      setIncludedSections({ ...FALLBACK_INCLUDED, ...(rs.included_sections || {}) });
    }
  }, [open, rs]);

  if (!open) return null;

  const effectiveSettings: ResumeSettings = rs ?? {
    id: 'default',
    user_id: null,
    template_name: 'Original PPT Template',
    color_style: colorStyle,
    custom_primary_color: customPrimary,
    custom_secondary_color: customSecondary,
    include_photo: includePhoto,
    resume_format: format,
    section_order: [
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
      'certificates',
      'languages',
      'contact',
    ],
    included_sections: includedSections,
    custom_headline: '',
    custom_summary: '',
    published_pdf_url: '',
    published_pdf_path: '',
    last_generated_at: null,
    last_published_at: null,
    is_published: false,
    updated_at: '',
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-modal-title"
    >
      <div className={`modal-card resume-options-modal ${showPreview ? 'has-preview' : ''}`}>
        <div className="modal-header">
          <div>
            <h3 id="resume-modal-title" style={{ margin: 0 }}>
              Resume Download Options
            </h3>
            <p className="muted-sm">
              Customize layout, photo, colours, and sections using live published portfolio data.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className={`resume-modal-body ${showPreview ? 'split-view' : ''}`}>
          <div className="resume-options-form">
            <div className="option-group">
              <label>A. Include Profile Photograph?</label>
              <div className="radio-pill-row">
                <button
                  type="button"
                  className={`choice-pill ${includePhoto ? 'is-selected' : ''}`}
                  onClick={() => setIncludePhoto(true)}
                >
                  Yes — Include Photograph
                </button>
                <button
                  type="button"
                  className={`choice-pill ${!includePhoto ? 'is-selected' : ''}`}
                  onClick={() => setIncludePhoto(false)}
                >
                  No — Without Photograph
                </button>
              </div>
            </div>

            <div className="option-group">
              <label htmlFor="pub-resume-color">B. Resume Colour Style</label>
              <select
                id="pub-resume-color"
                value={colorStyle}
                onChange={(e) => setColorStyle(e.target.value as ResumeColorStyle)}
              >
                {COLOR_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </select>

              {colorStyle === 'Custom Colours' && (
                <div className="custom-color-pickers">
                  <div>
                    <label htmlFor="pub-custom-primary">Primary</label>
                    <input
                      id="pub-custom-primary"
                      type="color"
                      value={customPrimary}
                      onChange={(e) => setCustomPrimary(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="pub-custom-secondary">Secondary</label>
                    <input
                      id="pub-custom-secondary"
                      type="color"
                      value={customSecondary}
                      onChange={(e) => setCustomSecondary(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="option-group">
              <label>C. Resume Format</label>
              <div className="radio-pill-row">
                {RESUME_FORMATS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    className={`choice-pill ${format === fmt ? 'is-selected' : ''}`}
                    onClick={() => setFormat(fmt)}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="option-group">
              <label>D. Resume Content</label>
              <div className="section-checkbox-grid">
                {CONTENT_SECTIONS.map((sec) => (
                  <label key={sec.key} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={includedSections[sec.key] ?? true}
                      onChange={(e) =>
                        setIncludedSections((prev) => ({
                          ...prev,
                          [sec.key]: e.target.checked,
                        }))
                      }
                    />
                    <span>{sec.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {showPreview && (
            <div className="resume-modal-preview-pane">
              <ResumeSheetPreview
                profile={data.profile}
                experiences={data.experiences}
                education={data.education}
                skills={data.skills}
                projects={data.projects}
                certificates={data.certificates}
                languages={data.languages}
                settings={effectiveSettings}
                includePhoto={includePhoto}
                colorStyle={colorStyle}
                customPrimary={customPrimary}
                customSecondary={customSecondary}
                format={format}
                includedSections={includedSections}
              />
            </div>
          )}
        </div>

        <div className="modal-footer resume-modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPreview((p) => !p)}
          >
            {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{showPreview ? 'Hide Preview' : 'Preview Resume'}</span>
          </button>

          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>

          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              void onDownload({
                includePhoto,
                colorStyle,
                customPrimary,
                customSecondary,
                format,
                includedSections,
              })
            }
          >
            {format === 'Print Preview' ? <Printer size={15} /> : <Download size={15} />}
            <span>
              {busy
                ? 'Preparing Resume...'
                : format === 'Print Preview'
                  ? 'Open Print Preview'
                  : 'Download My Resume PDF'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
