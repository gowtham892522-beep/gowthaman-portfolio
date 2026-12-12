import {
  RESUME_FONT_DISCLOSURE,
  formatResumeEducationCgpa,
  resolveResumePalette,
} from '../../lib/resumePdf';
import { formatDateRange } from '../../lib/validation';
import type {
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
} from '../../types/portfolio';

interface ResumeSheetPreviewProps {
  profile: Profile | null;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  projects: Project[];
  certificates: Certificate[];
  languages: Language[];
  settings: ResumeSettings;
  includePhoto?: boolean;
  colorStyle?: ResumeColorStyle;
  customPrimary?: string;
  customSecondary?: string;
  format?: ResumeFormat;
  templateName?: ResumeTemplateName;
  includedSections?: Record<ResumeSectionKey, boolean>;
}

function toCssRgb(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function ResumeSheetPreview({
  profile,
  experiences,
  education,
  skills,
  projects,
  certificates,
  languages,
  settings,
  includePhoto,
  colorStyle,
  customPrimary,
  customSecondary,
  format,
  templateName,
  includedSections,
}: ResumeSheetPreviewProps) {
  const activeTemplate = templateName ?? settings.template_name ?? 'Original PPT Template';
  const activeStyle = colorStyle ?? settings.color_style ?? 'Original PPT Colours';
  const palette = resolveResumePalette(
    activeStyle,
    customPrimary ?? settings.custom_primary_color,
    customSecondary ?? settings.custom_secondary_color
  );
  const activePhoto = includePhoto ?? settings.include_photo ?? true;
  const activeFormat = format ?? settings.resume_format ?? 'PDF — A4';
  const isCompact = activeFormat === 'PDF — A4 Compact';
  const sections = includedSections ?? settings.included_sections;
  const order = settings.section_order?.length
    ? settings.section_order
    : ([
        'summary',
        'experience',
        'education',
        'skills',
        'projects',
        'certificates',
        'languages',
        'contact',
      ] as ResumeSectionKey[]);

  const primaryCss = toCssRgb(palette.primary);
  const secondaryCss = toCssRgb(palette.secondary);
  const bodyCss = toCssRgb(palette.body);
  const mutedCss = toCssRgb(palette.muted);
  const ruleCss = toCssRgb(palette.rule);

  const showPhoto = Boolean(activePhoto && profile?.avatar_url);
  const centerHeader = !showPhoto && activeTemplate === 'Corporate Classic';

  const contactItems = [
    profile?.email,
    profile?.phone,
    profile?.location,
    profile?.linkedin_url?.replace(/^https?:\/\//, ''),
    profile?.website_url?.replace(/^https?:\/\//, ''),
  ].filter(Boolean);

  return (
    <div
      className={`resume-tnr-sheet ${isCompact ? 'is-compact' : ''} template-${activeTemplate.toLowerCase().replace(/\s+/g, '-')}`}
      style={{ color: bodyCss }}
    >
      <div className="resume-tnr-meta-bar">
        <span>
          {activeTemplate} · {activeStyle} · {activeFormat}
        </span>
      </div>

      <header
        className={`resume-tnr-header ${showPhoto ? 'with-photo' : 'no-photo'} ${centerHeader ? 'is-centered' : ''}`}
        style={{ borderBottomColor: primaryCss }}
      >
        <div className="resume-tnr-header-text">
          <h2 style={{ color: primaryCss }}>{profile?.full_name || 'Gowthaman D'}</h2>
          {(settings.custom_headline || profile?.headline) && (
            <p className="resume-tnr-headline" style={{ color: secondaryCss }}>
              {settings.custom_headline || profile?.headline}
            </p>
          )}
          {(sections?.contact ?? true) && contactItems.length > 0 && (
            <p className="resume-tnr-contact" style={{ color: mutedCss }}>
              {contactItems.join('  |  ')}
            </p>
          )}
        </div>

        {showPhoto && profile?.avatar_url && (
          <div className="resume-tnr-photo-box">
            <img src={profile.avatar_url} alt={profile.full_name || 'Profile'} />
          </div>
        )}
      </header>

      {order.map((key) => {
        if (!sections?.[key]) return null;

        if (key === 'summary') {
          const text = (
            settings.custom_summary ||
            profile?.summary ||
            profile?.career_objective ||
            ''
          ).trim();
          if (!text) return null;
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                PROFESSIONAL SUMMARY
              </h3>
              <p>{text}</p>
            </section>
          );
        }

        if (key === 'experience' && experiences.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                PROFESSIONAL EXPERIENCE
              </h3>
              {experiences.map((exp) => (
                <div key={exp.id} className="resume-tnr-entry">
                  <div className="resume-tnr-row">
                    <strong style={{ color: primaryCss }}>
                      {exp.title} — {exp.company_name}
                      {exp.employment_type ? ` (${exp.employment_type})` : ''}
                    </strong>
                    <span className="resume-tnr-date" style={{ color: mutedCss }}>
                      {formatDateRange(exp.start_date, exp.end_date, exp.is_current)}
                    </span>
                  </div>
                  {exp.location && (
                    <div className="resume-tnr-sub" style={{ color: mutedCss }}>
                      {exp.location}
                    </div>
                  )}
                  {exp.description && <p>{exp.description}</p>}
                  {exp.responsibilities.length > 0 && (
                    <ul>
                      {exp.responsibilities.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                  {exp.achievements.length > 0 && (
                    <ul>
                      {exp.achievements.map((a, i) => (
                        <li key={i}>Achievement: {a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          );
        }

        if (key === 'education' && education.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                EDUCATION
              </h3>
              {education.map((edu) => {
                const cgpa = formatResumeEducationCgpa(edu);
                return (
                  <div key={edu.id} className="resume-tnr-entry">
                    <div className="resume-tnr-row">
                      <strong style={{ color: primaryCss }}>{edu.degree}</strong>
                      <span className="resume-tnr-date" style={{ color: mutedCss }}>
                        {edu.start_year} – {edu.end_year || edu.status}
                      </span>
                    </div>
                    <div className="resume-tnr-sub" style={{ color: secondaryCss }}>
                      {[edu.institution, edu.university, edu.location, cgpa]
                        .filter(Boolean)
                        .join('  |  ')}
                    </div>
                    {edu.description && <p>{edu.description}</p>}
                  </div>
                );
              })}
            </section>
          );
        }

        if (key === 'skills' && skills.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                CORE SKILLS & TOOLS
              </h3>
              <p>{skills.map((s) => `${s.name} (${s.proficiency_level})`).join('  •  ')}</p>
            </section>
          );
        }

        if (key === 'projects' && projects.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                PROJECTS
              </h3>
              {projects.map((p) => (
                <div key={p.id} className="resume-tnr-entry">
                  <div className="resume-tnr-row">
                    <strong style={{ color: primaryCss }}>{p.title}</strong>
                    <span className="resume-tnr-date" style={{ color: mutedCss }}>
                      {formatDateRange(p.start_date, p.end_date, false)}
                    </span>
                  </div>
                  {p.responsibilities && (
                    <div className="resume-tnr-sub" style={{ color: secondaryCss }}>
                      {p.responsibilities}
                    </div>
                  )}
                  {p.description && <p>{p.description}</p>}
                  {p.outcome && <p>• Outcome: {p.outcome}</p>}
                </div>
              ))}
            </section>
          );
        }

        if (key === 'certificates' && certificates.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                CERTIFICATIONS & ACHIEVEMENTS
              </h3>
              <ul>
                {certificates.map((c) => (
                  <li key={c.id}>
                    <strong>{c.title}</strong> — {c.issuing_organization}
                    {c.completion_date ? ` (${c.completion_date.slice(0, 7)})` : ''}
                    {c.credential_id ? ` · ID: ${c.credential_id}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          );
        }

        if (key === 'languages' && languages.length > 0) {
          return (
            <section key={key} className="resume-tnr-section">
              <h3
                className={activeTemplate === 'Modern Corporate' ? 'has-accent-bar' : ''}
                style={{ color: primaryCss, borderBottomColor: ruleCss }}
              >
                LANGUAGES
              </h3>
              <p>{languages.map((l) => `${l.name} (${l.proficiency})`).join('  |  ')}</p>
            </section>
          );
        }

        return null;
      })}

      <p className="resume-font-disclosure">{RESUME_FONT_DISCLOSURE}</p>
    </div>
  );
}
