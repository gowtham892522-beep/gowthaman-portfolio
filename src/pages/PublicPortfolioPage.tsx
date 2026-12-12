import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { AboutSection } from '../components/public/AboutSection';
import { CategoryDirectoryBar } from '../components/public/CategoryDirectoryBar';
import { CertificatesSection } from '../components/public/CertificatesSection';
import { ContactSection } from '../components/public/ContactSection';
import { CustomCategorySections } from '../components/public/CustomCategorySections';
import { EducationSection } from '../components/public/EducationSection';
import { ExperienceSection } from '../components/public/ExperienceSection';
import { HeroSection } from '../components/public/HeroSection';
import { ProjectsSection } from '../components/public/ProjectsSection';
import { PublicFooter } from '../components/public/PublicFooter';
import { PublicNavbar } from '../components/public/PublicNavbar';
import {
  ResumeDownloadModal,
  type ResumeDownloadSelection,
} from '../components/public/ResumeDownloadModal';
import { SkillsSection } from '../components/public/SkillsSection';
import { useNotifications } from '../context/NotificationContext';
import { usePublicPortfolio } from '../hooks/usePublicPortfolio';
import { DEFAULT_SECTION_ORDER, DEFAULT_VISIBLE_SECTIONS } from '../lib/careerStages';
import { generateResumePdfBlobAsync, triggerBlobDownload } from '../lib/resumePdf';
import { trackVisitorEvent } from '../services/portfolioService';
import type { Category, Certificate, PortfolioSectionKey, ResumeSettings } from '../types/portfolio';

export function PublicPortfolioPage() {
  const { data, loading, error, reload } = usePublicPortfolio();
  const { notify } = useNotifications();
  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(null);
  const [downloadingResume, setDownloadingResume] = useState(false);
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [activeCertActionId, setActiveCertActionId] = useState<string | null>(null);

  useEffect(() => {
    void trackVisitorEvent(window.location.pathname || '/', 'Home');
  }, []);

  useEffect(() => {
    if (data.siteSettings?.site_title) {
      document.title = data.siteSettings.site_title;
    } else if (data.profile?.full_name) {
      document.title = `${data.profile.full_name} | Professional Portfolio`;
    }
  }, [data.siteSettings, data.profile]);

  const visibleSections = useMemo(() => {
    return {
      ...DEFAULT_VISIBLE_SECTIONS,
      ...(data.careerProfile?.visible_sections ?? {}),
    };
  }, [data.careerProfile]);

  const sectionOrder = useMemo(() => {
    const order = data.careerProfile?.section_order;
    return order && order.length > 0 ? order : DEFAULT_SECTION_ORDER;
  }, [data.careerProfile]);

  const handleSelectCategory = (cat: Category | null) => {
    if (!cat) {
      setActiveCategorySlug(null);
      return;
    }
    setActiveCategorySlug(cat.slug);
    void trackVisitorEvent(window.location.pathname || '/', cat.name);
    const scopeMap: Record<string, string> = {
      experience: 'experience',
      project: 'projects',
      certificate: 'certificates',
      skill: 'skills',
      education: 'education',
      achievement: `cat-${cat.slug}`,
      custom: `cat-${cat.slug}`,
    };
    const targetId = scopeMap[cat.module_scope] || `cat-${cat.slug}`;
    const el = document.getElementById(targetId) || document.getElementById('custom-categories');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenDocument = async (url: string, label: string) => {
    if (!url) {
      await notify({
        type: 'error',
        message: 'This document is currently unavailable.',
      });
      return;
    }
    await notify({
      type: 'info',
      message: `Opening ${label || 'document'}...`,
      durationMs: 2500,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleViewCertificate = async (cert: Certificate) => {
    if (!cert.pdf_url) {
      await notify({
        type: 'error',
        title: 'Document Unavailable',
        message: 'This certificate PDF is currently unavailable. Please check back later.',
      });
      return;
    }
    setActiveCertActionId(cert.id);
    try {
      await notify({
        type: 'info',
        message: 'Opening certificate...',
        durationMs: 2200,
      });
      window.open(cert.pdf_url, '_blank', 'noopener,noreferrer');
    } finally {
      setActiveCertActionId(null);
    }
  };

  const handleDownloadCertificate = async (cert: Certificate) => {
    if (!cert.pdf_url) {
      await notify({
        type: 'error',
        title: 'Download Unavailable',
        message: 'This certificate PDF is currently unavailable for download.',
      });
      return;
    }
    setActiveCertActionId(cert.id);
    try {
      const response = await fetch(cert.pdf_url);
      if (!response.ok) {
        throw new Error('Unavailable');
      }
      const blob = await response.blob();
      const safeName = `${cert.title.replace(/[^a-zA-Z0-9-_]+/g, '_')}.pdf`;
      triggerBlobDownload(blob, safeName);
      await notify({
        type: 'success',
        message: `Certificate download started: ${cert.title}`,
        durationMs: 3500,
      });
    } catch {
      await notify({
        type: 'error',
        title: 'Download Failed',
        message: 'Unable to download this certificate right now. Please try opening it instead.',
      });
    } finally {
      setActiveCertActionId(null);
    }
  };

  const handleOpenResumeOptions = () => {
    setResumeModalOpen(true);
  };

  const handleDownloadResumeWithSelection = async (selection: ResumeDownloadSelection) => {
    const ownerSlug = (data.profile?.full_name || 'Gowthaman_D').replace(/\s+/g, '_');
    const rs = data.resumeSettings;

    const effectiveSettings: ResumeSettings = rs ?? {
      id: 'default',
      user_id: null,
      template_name: 'Original PPT Template',
      color_style: selection.colorStyle,
      custom_primary_color: selection.customPrimary,
      custom_secondary_color: selection.customSecondary,
      include_photo: selection.includePhoto,
      resume_format: selection.format,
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
      included_sections: selection.includedSections,
      custom_headline: '',
      custom_summary: '',
      published_pdf_url: '',
      published_pdf_path: '',
      last_generated_at: null,
      last_published_at: null,
      is_published: false,
      updated_at: '',
    };

    const matchesPublishedDefaults =
      Boolean(rs?.published_pdf_url) &&
      selection.format !== 'Print Preview' &&
      selection.includePhoto === (rs?.include_photo ?? true) &&
      selection.colorStyle === (rs?.color_style ?? 'Original PPT Colours') &&
      selection.format === (rs?.resume_format ?? 'PDF — A4') &&
      JSON.stringify(selection.includedSections) === JSON.stringify(rs?.included_sections);

    setDownloadingResume(true);
    try {
      await notify({
        type: 'info',
        message: 'Your resume download is starting.',
        durationMs: 3000,
      });

      if (matchesPublishedDefaults && rs?.published_pdf_url) {
        const response = await fetch(rs.published_pdf_url);
        if (response.ok) {
          const blob = await response.blob();
          triggerBlobDownload(blob, `${ownerSlug}_Resume.pdf`);
          setResumeModalOpen(false);
          return;
        }
      }

      const blob = await generateResumePdfBlobAsync({
        profile: data.profile,
        experiences: data.experiences,
        education: data.education,
        skills: data.skills,
        projects: data.projects,
        certificates: data.certificates,
        languages: data.languages,
        settings: effectiveSettings,
        includePhotoOverride: selection.includePhoto,
        colorStyleOverride: selection.colorStyle,
        customPrimaryOverride: selection.customPrimary,
        customSecondaryOverride: selection.customSecondary,
        formatOverride: selection.format === 'Print Preview' ? 'PDF — A4' : selection.format,
        includedSectionsOverride: selection.includedSections,
      });

      if (selection.format === 'Print Preview') {
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } else {
        triggerBlobDownload(blob, `${ownerSlug}_Resume.pdf`);
      }
      setResumeModalOpen(false);
    } catch {
      await notify({
        type: 'error',
        title: 'Resume Unavailable',
        message: 'Unable to generate the resume PDF right now. Please try again.',
      });
    } finally {
      setDownloadingResume(false);
    }
  };

  const renderSection = (key: PortfolioSectionKey) => {
    if (!visibleSections[key]) return null;

    switch (key) {
      case 'about':
        return (
          <AboutSection
            key="about"
            profile={data.profile}
            languages={data.languages}
            snapshots={data.snapshots}
            showLanguages={visibleSections.languages}
          />
        );
      case 'experience':
        return (
          <ExperienceSection
            key="experience"
            experiences={data.experiences}
            categories={data.categories}
            onOpenDocument={handleOpenDocument}
          />
        );
      case 'skills':
        return (
          <SkillsSection
            key="skills"
            skills={data.skills}
            categories={data.categories}
          />
        );
      case 'education':
        return (
          <EducationSection
            key="education"
            education={data.education}
            categories={data.categories}
          />
        );
      case 'projects':
        return (
          <ProjectsSection
            key="projects"
            projects={data.projects}
            categories={data.categories}
          />
        );
      case 'certificates':
        return (
          <CertificatesSection
            key="certificates"
            certificates={data.certificates}
            categories={data.categories}
            onViewCertificate={handleViewCertificate}
            onDownloadCertificate={handleDownloadCertificate}
            activeCertActionId={activeCertActionId}
          />
        );
      case 'custom':
        return (
          <CustomCategorySections
            key="custom"
            categories={data.categories}
            customContents={data.customContents}
            activeCategorySlug={activeCategorySlug}
          />
        );
      case 'contact':
        return (
          <ContactSection
            key="contact"
            profile={data.profile}
            siteSettings={data.siteSettings}
          />
        );
      case 'languages':
      default:
        return null;
    }
  };

  const ownerName = data.profile?.full_name || 'Gowthaman D';

  return (
    <div className="public-shell">
      <PublicNavbar
        ownerName={ownerName}
        showResumeButton={data.siteSettings?.show_resume_button ?? true}
        onDownloadResume={handleOpenResumeOptions}
        downloadingResume={downloadingResume}
      />

      <main>
        {error && (
          <div className="container" style={{ paddingTop: '1.25rem' }}>
            <div className="inline-banner banner-error">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{error}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        <HeroSection
          profile={data.profile}
          careerProfile={data.careerProfile}
          hasPublishedResume={Boolean(data.resumeSettings?.published_pdf_url)}
          showResumeButton={data.siteSettings?.show_resume_button ?? true}
          onDownloadResume={handleOpenResumeOptions}
          downloadingResume={downloadingResume}
        />

        {(data.siteSettings?.show_category_directory ?? true) && (
          <CategoryDirectoryBar
            categories={data.categories}
            activeCategorySlug={activeCategorySlug}
            onSelectCategory={handleSelectCategory}
          />
        )}

        {loading ? (
          <div className="container loading-state">
            <div className="spinner" aria-hidden="true" />
            <p>Loading latest published portfolio...</p>
          </div>
        ) : (
          sectionOrder.map(renderSection)
        )}
      </main>

      <PublicFooter ownerName={ownerName} siteSettings={data.siteSettings} />

      <ResumeDownloadModal
        open={resumeModalOpen}
        data={data}
        busy={downloadingResume}
        onClose={() => setResumeModalOpen(false)}
        onDownload={handleDownloadResumeWithSelection}
      />
    </div>
  );
}
