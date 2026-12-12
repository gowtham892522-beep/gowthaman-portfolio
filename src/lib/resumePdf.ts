import { jsPDF } from 'jspdf';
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
} from '../types/portfolio';
import { formatDateRange } from './validation';

export const RESUME_FONT_DISCLOSURE =
  'Typography uses PDF standard Times-Roman / Times-Bold (Times New Roman compatible metrics) so text remains selectable without embedding proprietary Microsoft font binaries.';

export interface ResumeBuildInput {
  profile: Profile | null;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  projects: Project[];
  certificates: Certificate[];
  languages: Language[];
  settings: ResumeSettings;
  includePhotoOverride?: boolean;
  colorStyleOverride?: ResumeColorStyle;
  customPrimaryOverride?: string;
  customSecondaryOverride?: string;
  formatOverride?: ResumeFormat;
  templateOverride?: ResumeTemplateName;
  includedSectionsOverride?: Record<ResumeSectionKey, boolean>;
}

export interface ColorPaletteRGB {
  primary: [number, number, number];
  secondary: [number, number, number];
  body: [number, number, number];
  muted: [number, number, number];
  rule: [number, number, number];
}

export function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function resolveResumePalette(
  style: ResumeColorStyle,
  customPrimary = '#172554',
  customSecondary = '#0f766e'
): ColorPaletteRGB {
  switch (style) {
    case 'Navy Blue Professional':
      return {
        primary: [15, 23, 42],
        secondary: [30, 58, 138],
        body: [30, 41, 59],
        muted: [71, 85, 105],
        rule: [30, 58, 138],
      };
    case 'Royal Blue Corporate':
      return {
        primary: [30, 64, 175],
        secondary: [37, 99, 235],
        body: [30, 41, 59],
        muted: [71, 85, 105],
        rule: [37, 99, 235],
      };
    case 'Teal Professional':
      return {
        primary: [15, 118, 110],
        secondary: [13, 148, 136],
        body: [30, 41, 59],
        muted: [71, 85, 105],
        rule: [15, 118, 110],
      };
    case 'Black & White ATS':
      return {
        primary: [0, 0, 0],
        secondary: [34, 34, 34],
        body: [20, 20, 20],
        muted: [75, 75, 75],
        rule: [0, 0, 0],
      };
    case 'Custom Colours': {
      const p = hexToRgb(customPrimary, [23, 37, 84]);
      const s = hexToRgb(customSecondary, [15, 118, 110]);
      return {
        primary: p,
        secondary: s,
        body: [30, 41, 59],
        muted: [71, 85, 105],
        rule: s,
      };
    }
    case 'Original PPT Colours':
    default:
      return {
        primary: [23, 37, 84],
        secondary: [15, 118, 110],
        body: [36, 50, 71],
        muted: [82, 98, 120],
        rule: [30, 64, 175],
      };
  }
}

export function formatResumeEducationCgpa(edu: Education): string {
  if (!edu.grade) return '';
  const label = edu.cgpa_label?.trim() || 'CGPA';
  const sem = edu.current_semester?.trim();
  return sem ? `${edu.grade} ${label} (${sem})` : `${edu.grade} ${label}`;
}

interface LoadedPhoto {
  dataUrl: string;
  width: number;
  height: number;
}

async function loadImageForPdf(url: string): Promise<LoadedPhoto | null> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    return await new Promise<LoadedPhoto | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 300;
          canvas.height = img.naturalHeight || 360;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(objectUrl);
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          URL.revokeObjectURL(objectUrl);
          resolve({
            dataUrl,
            width: canvas.width,
            height: canvas.height,
          });
        } catch {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.src = objectUrl;
    });
  } catch {
    return null;
  }
}

function renderResumeDoc(input: ResumeBuildInput, loadedPhoto: LoadedPhoto | null): Blob {
  const { profile, experiences, education, skills, projects, certificates, languages, settings } =
    input;

  const template = templateFor(input.templateOverride ?? settings.template_name);
  const colorStyle = input.colorStyleOverride ?? settings.color_style ?? 'Original PPT Colours';
  const palette = resolveResumePalette(
    colorStyle,
    input.customPrimaryOverride ?? settings.custom_primary_color,
    input.customSecondaryOverride ?? settings.custom_secondary_color
  );
  const format = input.formatOverride ?? settings.resume_format ?? 'PDF — A4';
  const isCompact = format === 'PDF — A4 Compact';
  const includePhoto = input.includePhotoOverride ?? settings.include_photo ?? true;
  const includedSections = input.includedSectionsOverride ?? settings.included_sections;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89pt
  const marginX = isCompact ? 34 : 44;
  const maxWidth = pageWidth - marginX * 2;
  const baseFont = isCompact ? 9.5 : 10.5;
  const lineRatio = isCompact ? 1.3 : 1.42;
  let cursorY = isCompact ? 38 : 48;

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - (isCompact ? 36 : 46)) {
      doc.addPage();
      cursorY = isCompact ? 38 : 48;
    }
  };

  const writeWrapped = (
    text: string,
    opts?: {
      fontSize?: number;
      style?: 'normal' | 'bold' | 'italic' | 'bolditalic';
      color?: [number, number, number];
      indent?: number;
      maxLineWidth?: number;
      gapAfter?: number;
      align?: 'left' | 'center';
    }
  ) => {
    const clean = text.trim();
    if (!clean) return;
    const fontSize = opts?.fontSize ?? baseFont;
    const indent = opts?.indent ?? 0;
    const lineHeight = fontSize * lineRatio;
    const availWidth = (opts?.maxLineWidth ?? maxWidth) - indent;

    doc.setFont('times', opts?.style ?? 'normal');
    doc.setFontSize(fontSize);
    const rgb = opts?.color ?? palette.body;
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);

    const lines = doc.splitTextToSize(clean, availWidth) as string[];
    lines.forEach((line) => {
      ensureSpace(lineHeight);
      if (opts?.align === 'center') {
        doc.text(line, pageWidth / 2, cursorY, { align: 'center' });
      } else {
        doc.text(line, marginX + indent, cursorY);
      }
      cursorY += lineHeight;
    });
    if (opts?.gapAfter) {
      cursorY += opts.gapAfter;
    }
  };

  const writeTitleWithRightDate = (
    titleText: string,
    rightDateText: string,
    opts?: { fontSize?: number; color?: [number, number, number] }
  ) => {
    const fontSize = opts?.fontSize ?? baseFont + 0.5;
    const lineHeight = fontSize * lineRatio;
    ensureSpace(lineHeight + 18);

    const dateWidth = rightDateText ? doc.getTextWidth(rightDateText) + 14 : 0;
    const titleMaxWidth = maxWidth - dateWidth;

    doc.setFont('times', 'bold');
    doc.setFontSize(fontSize);
    const rgb = opts?.color ?? palette.primary;
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);

    const titleLines = doc.splitTextToSize(titleText, titleMaxWidth) as string[];
    titleLines.forEach((line, idx) => {
      ensureSpace(lineHeight);
      doc.text(line, marginX, cursorY);
      if (idx === 0 && rightDateText) {
        doc.setFont('times', 'normal');
        doc.setFontSize(fontSize - 0.5);
        doc.setTextColor(palette.muted[0], palette.muted[1], palette.muted[2]);
        doc.text(rightDateText, pageWidth - marginX, cursorY, { align: 'right' });
        doc.setFont('times', 'bold');
        doc.setFontSize(fontSize);
        doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      }
      cursorY += lineHeight;
    });
  };

  const writeSectionHeader = (title: string) => {
    // Keep heading with at least ~3 lines of following content
    ensureSpace(64);
    cursorY += isCompact ? 6 : 10;

    if (template === 'Modern Corporate') {
      doc.setFillColor(palette.primary[0], palette.primary[1], palette.primary[2]);
      doc.rect(marginX, cursorY - 10, 4, 13, 'F');
    }

    doc.setFont('times', 'bold');
    doc.setFontSize(isCompact ? 11 : 12);
    doc.setTextColor(palette.primary[0], palette.primary[1], palette.primary[2]);
    const labelX = template === 'Modern Corporate' ? marginX + 10 : marginX;
    doc.text(title.toUpperCase(), labelX, cursorY);
    cursorY += 5;

    doc.setDrawColor(palette.rule[0], palette.rule[1], palette.rule[2]);
    doc.setLineWidth(template === 'ATS Professional' ? 0.7 : 1.1);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += isCompact ? 11 : 14;
  };

  // ============================================================================
  // Header Block (Photo-aware vs Full-width No-Photo)
  // ============================================================================
  const fullName = profile?.full_name?.trim() || 'Gowthaman D';
  const headline = (settings.custom_headline || profile?.headline || '').trim();

  const hasPhoto = Boolean(includePhoto && loadedPhoto);
  const photoBoxW = 68;
  const photoBoxH = 82;
  const headerTextWidth = hasPhoto ? maxWidth - photoBoxW - 18 : maxWidth;
  const headerStartY = cursorY;

  if (hasPhoto && loadedPhoto) {
    const ratio = loadedPhoto.width / loadedPhoto.height;
    let drawW = photoBoxW;
    let drawH = drawW / ratio;
    if (drawH > photoBoxH) {
      drawH = photoBoxH;
      drawW = drawH * ratio;
    }
    const drawX = pageWidth - marginX - drawW;
    const drawY = headerStartY - 12;
    doc.addImage(loadedPhoto.dataUrl, 'JPEG', drawX, drawY, drawW, drawH);
  }

  const centerHeader = !hasPhoto && template === 'Corporate Classic';

  doc.setFont('times', 'bold');
  doc.setFontSize(isCompact ? 19 : 22);
  doc.setTextColor(palette.primary[0], palette.primary[1], palette.primary[2]);
  if (centerHeader) {
    doc.text(fullName, pageWidth / 2, cursorY, { align: 'center' });
  } else {
    doc.text(fullName, marginX, cursorY);
  }
  cursorY += isCompact ? 17 : 20;

  if (headline) {
    writeWrapped(headline, {
      fontSize: isCompact ? 10.5 : 11.5,
      style: 'italic',
      color: palette.secondary,
      maxLineWidth: headerTextWidth,
      gapAfter: 3,
      align: centerHeader ? 'center' : 'left',
    });
  }

  if (includedSections?.contact ?? true) {
    const contactTokens: { label: string; url?: string }[] = [];
    if (profile?.email?.trim()) {
      contactTokens.push({ label: profile.email.trim(), url: `mailto:${profile.email.trim()}` });
    }
    if (profile?.phone?.trim()) {
      contactTokens.push({
        label: profile.phone.trim(),
        url: `tel:${profile.phone.trim().replace(/\s+/g, '')}`,
      });
    }
    if (profile?.location?.trim()) {
      contactTokens.push({ label: profile.location.trim() });
    }
    if (profile?.linkedin_url?.trim()) {
      contactTokens.push({
        label: profile.linkedin_url.trim().replace(/^https?:\/\//, ''),
        url: profile.linkedin_url.trim(),
      });
    }
    if (profile?.website_url?.trim()) {
      contactTokens.push({
        label: profile.website_url.trim().replace(/^https?:\/\//, ''),
        url: profile.website_url.trim(),
      });
    }

    if (contactTokens.length > 0) {
      doc.setFont('times', 'normal');
      doc.setFontSize(isCompact ? 9 : 9.5);
      doc.setTextColor(palette.muted[0], palette.muted[1], palette.muted[2]);
      const lineStr = contactTokens.map((t) => t.label).join('  |  ');

      if (centerHeader || doc.getTextWidth(lineStr) > headerTextWidth) {
        writeWrapped(lineStr, {
          fontSize: isCompact ? 9 : 9.5,
          color: palette.muted,
          maxLineWidth: headerTextWidth,
          gapAfter: 4,
          align: centerHeader ? 'center' : 'left',
        });
      } else {
        let linkX = marginX;
        contactTokens.forEach((tok, idx) => {
          if (tok.url) {
            doc.textWithLink(tok.label, linkX, cursorY, { url: tok.url });
          } else {
            doc.text(tok.label, linkX, cursorY);
          }
          linkX += doc.getTextWidth(tok.label);
          if (idx < contactTokens.length - 1) {
            const sep = '  |  ';
            doc.text(sep, linkX, cursorY);
            linkX += doc.getTextWidth(sep);
          }
        });
        cursorY += 13;
      }
    }
  }

  if (hasPhoto) {
    cursorY = Math.max(cursorY, headerStartY + photoBoxH - 4);
  }

  doc.setDrawColor(palette.primary[0], palette.primary[1], palette.primary[2]);
  doc.setLineWidth(1.4);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += isCompact ? 8 : 12;

  // ============================================================================
  // Body Sections
  // ============================================================================
  const renderSection = (key: ResumeSectionKey) => {
    if (!includedSections?.[key]) return;

    switch (key) {
      case 'summary': {
        const summaryText = (
          settings.custom_summary ||
          profile?.summary ||
          profile?.career_objective ||
          ''
        ).trim();
        if (!summaryText) return;
        writeSectionHeader('Professional Summary');
        writeWrapped(summaryText, { gapAfter: 3 });
        break;
      }

      case 'experience': {
        if (experiences.length === 0) return;
        writeSectionHeader('Professional Experience');
        experiences.forEach((exp) => {
          const dates = formatDateRange(exp.start_date, exp.end_date, exp.is_current);
          const roleHeading = `${exp.title} — ${exp.company_name}${exp.employment_type ? ` (${exp.employment_type})` : ''}`;
          writeTitleWithRightDate(roleHeading, dates);

          if (exp.location) {
            writeWrapped(exp.location, {
              fontSize: baseFont - 1,
              style: 'italic',
              color: palette.muted,
              gapAfter: 2,
            });
          }
          if (exp.description) {
            writeWrapped(exp.description, { gapAfter: 2 });
          }
          exp.responsibilities.forEach((resp) => {
            writeWrapped(`• ${resp}`, { indent: 10 });
          });
          exp.achievements.forEach((ach) => {
            writeWrapped(`• Achievement: ${ach}`, { indent: 10 });
          });
          if (exp.skills_used.length > 0) {
            writeWrapped(`Key Skills: ${exp.skills_used.join(', ')}`, {
              fontSize: baseFont - 1,
              color: palette.muted,
              gapAfter: isCompact ? 4 : 6,
            });
          } else {
            cursorY += isCompact ? 3 : 5;
          }
        });
        break;
      }

      case 'education': {
        if (education.length === 0) return;
        writeSectionHeader('Education');
        education.forEach((edu) => {
          const years = edu.end_year
            ? `${edu.start_year} – ${edu.end_year}`
            : `${edu.start_year} – ${edu.status}`;
          writeTitleWithRightDate(edu.degree, years);

          const cgpaText = formatResumeEducationCgpa(edu);
          const institutionLine = [edu.institution, edu.university, edu.location, cgpaText]
            .filter(Boolean)
            .join('  |  ');
          if (institutionLine) {
            writeWrapped(institutionLine, {
              fontSize: baseFont - 0.5,
              color: palette.secondary,
            });
          }
          if (edu.description) {
            writeWrapped(edu.description, { gapAfter: isCompact ? 3 : 5 });
          } else {
            cursorY += isCompact ? 3 : 5;
          }
        });
        break;
      }

      case 'skills': {
        if (skills.length === 0) return;
        writeSectionHeader('Core Skills & Tools');
        writeWrapped(
          skills.map((s) => (s.proficiency_level ? `${s.name} (${s.proficiency_level})` : s.name)).join('  •  '),
          { gapAfter: 3 }
        );
        break;
      }

      case 'projects': {
        if (projects.length === 0) return;
        writeSectionHeader('Projects');
        projects.forEach((proj) => {
          const dates = formatDateRange(proj.start_date, proj.end_date, false);
          writeTitleWithRightDate(proj.title, dates);
          if (proj.responsibilities) {
            writeWrapped(proj.responsibilities, {
              fontSize: baseFont - 0.5,
              style: 'italic',
              color: palette.secondary,
            });
          }
          if (proj.description) {
            writeWrapped(proj.description);
          }
          if (proj.outcome) {
            writeWrapped(`• Outcome: ${proj.outcome}`, { indent: 10 });
          }
          if (proj.tools_used.length > 0) {
            writeWrapped(`Tools: ${proj.tools_used.join(', ')}`, {
              fontSize: baseFont - 1,
              color: palette.muted,
              gapAfter: isCompact ? 3 : 5,
            });
          } else {
            cursorY += isCompact ? 3 : 5;
          }
        });
        break;
      }

      case 'certificates': {
        if (certificates.length === 0) return;
        writeSectionHeader('Certifications & Achievements');
        certificates.forEach((cert) => {
          const dateStr = cert.completion_date?.slice(0, 7) || cert.issue_date?.slice(0, 7) || '';
          const heading = `${cert.title} — ${cert.issuing_organization}`;
          writeTitleWithRightDate(`• ${heading}`, dateStr, {
            fontSize: baseFont,
            color: palette.body,
          });
          const sub = [
            cert.credential_id ? `Credential ID: ${cert.credential_id}` : '',
            cert.description,
          ]
            .filter(Boolean)
            .join(' — ');
          if (sub) {
            writeWrapped(sub, { indent: 12, fontSize: baseFont - 0.8, color: palette.muted, gapAfter: 2 });
          }
        });
        break;
      }

      case 'languages': {
        if (languages.length === 0) return;
        writeSectionHeader('Languages');
        writeWrapped(
          languages.map((l) => `${l.name} (${l.proficiency})`).join('  |  '),
          { gapAfter: 3 }
        );
        break;
      }

      case 'contact':
      default:
        break;
    }
  };

  const order = settings.section_order?.length
    ? settings.section_order
    : (['summary', 'experience', 'education', 'skills', 'projects', 'certificates', 'languages', 'contact'] as ResumeSectionKey[]);

  order.forEach(renderSection);

  return doc.output('blob');
}

function templateFor(name: string): ResumeTemplateName {
  if (
    name === 'Original PPT Template' ||
    name === 'Corporate Classic' ||
    name === 'ATS Professional' ||
    name === 'Modern Corporate'
  ) {
    return name;
  }
  return 'Original PPT Template';
}

export function generateResumePdfBlob(input: ResumeBuildInput): Blob {
  return renderResumeDoc(input, null);
}

export async function generateResumePdfBlobAsync(input: ResumeBuildInput): Promise<Blob> {
  const includePhoto = input.includePhotoOverride ?? input.settings.include_photo ?? true;
  const photoUrl = input.profile?.avatar_url;
  const loadedPhoto = includePhoto && photoUrl ? await loadImageForPdf(photoUrl) : null;
  return renderResumeDoc(input, loadedPhoto);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
