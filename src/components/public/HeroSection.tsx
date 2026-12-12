import { Award, Download, ExternalLink, Github, Linkedin, Mail, MapPin, Phone, Sparkles } from 'lucide-react';
import type { CareerProfile, Profile } from '../../types/portfolio';

interface HeroSectionProps {
  profile: Profile | null;
  careerProfile: CareerProfile | null;
  hasPublishedResume: boolean;
  showResumeButton?: boolean;
  onDownloadResume: () => void;
  downloadingResume: boolean;
}

export function HeroSection({
  profile,
  careerProfile,
  hasPublishedResume,
  showResumeButton = true,
  onDownloadResume,
  downloadingResume,
}: HeroSectionProps) {
  const fullName = profile?.full_name || 'Gowthaman D';
  const headline =
    profile?.headline || 'Human Resource Management & Business Operations Professional';
  const summary = profile?.summary || '';
  const avatarSrc = profile?.avatar_url || '/assets/gowthaman-profile.webp';

  const initials = fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <section id="home" className="hero-section hero-executive">
      <div className="container hero-grid">
        <div className="hero-content">
          <div className="hero-badges">
            {careerProfile?.career_stage && (
              <span className="hero-stage-badge">
                <Sparkles size={13} aria-hidden="true" />
                <span>{careerProfile.career_stage}</span>
              </span>
            )}
            {careerProfile?.professional_status && (
              <span className="hero-status-pill">{careerProfile.professional_status}</span>
            )}
          </div>

          <h1 className="hero-title">{fullName}</h1>
          <p className="hero-headline">{headline}</p>
          {summary && <p className="hero-summary">{summary}</p>}

          <div className="hero-meta-row">
            {profile?.location && (
              <span className="hero-meta-item">
                <MapPin size={15} aria-hidden="true" />
                <span>{profile.location}</span>
              </span>
            )}
            {profile?.email && (
              <a href={`mailto:${profile.email}`} className="hero-meta-item">
                <Mail size={15} aria-hidden="true" />
                <span>{profile.email}</span>
              </a>
            )}
            {profile?.phone && (
              <a href={`tel:${profile.phone.replace(/\s+/g, '')}`} className="hero-meta-item">
                <Phone size={15} aria-hidden="true" />
                <span>{profile.phone}</span>
              </a>
            )}
          </div>

          <div className="hero-cta-row">
            {showResumeButton && (
              <button
                type="button"
                className="btn btn-hero-light btn-lg"
                onClick={onDownloadResume}
                disabled={downloadingResume}
              >
                <Download size={18} aria-hidden="true" />
                <span>
                  {downloadingResume
                    ? 'Preparing...'
                    : hasPublishedResume
                      ? 'Download Resume'
                      : 'Download Resume'}
                </span>
              </button>
            )}

            <a href="#certificates" className="btn btn-hero-ghost btn-lg">
              <Award size={17} aria-hidden="true" />
              <span>View Certificates</span>
            </a>

            <a href="#contact" className="btn btn-hero-ghost btn-lg">
              <span>Contact Me</span>
            </a>
          </div>

          <div className="hero-socials">
            {profile?.linkedin_url && (
              <a
                href={profile.linkedin_url}
                target="_blank"
                rel="noopener noreferrer"
                className="social-chip-hero"
              >
                <Linkedin size={15} aria-hidden="true" />
                <span>LinkedIn Profile</span>
              </a>
            )}
            {profile?.github_url && (
              <a
                href={profile.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="social-chip-hero"
              >
                <Github size={15} aria-hidden="true" />
                <span>GitHub</span>
              </a>
            )}
            {profile?.website_url && (
              <a
                href={profile.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="social-chip-hero"
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span>Website</span>
              </a>
            )}
            {profile?.social_links?.map((link, idx) =>
              link.url ? (
                <a
                  key={`${link.label}-${idx}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="social-chip-hero"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>{link.label}</span>
                </a>
              ) : null
            )}
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-portrait-frame">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={`Professional portrait of ${fullName}`}
                className="hero-portrait-img"
              />
            ) : (
              <div className="hero-avatar-fallback" aria-label={fullName}>
                <span>{initials}</span>
              </div>
            )}
            <div className="hero-portrait-caption">
              <strong>People · Process · Performance</strong>
              <span>{fullName}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
