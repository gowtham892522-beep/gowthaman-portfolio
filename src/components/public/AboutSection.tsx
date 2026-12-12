import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Globe2, Target } from 'lucide-react';
import { getCategoryIcon } from '../../lib/iconMap';
import type { Language, ProfessionalSnapshot, Profile } from '../../types/portfolio';

interface AboutSectionProps {
  profile: Profile | null;
  languages: Language[];
  snapshots?: ProfessionalSnapshot[];
  showLanguages?: boolean;
}

export function AboutSection({
  profile,
  languages,
  snapshots = [],
  showLanguages = true,
}: AboutSectionProps) {
  const [expandedSnapId, setExpandedSnapId] = useState<string | null>(null);

  const hasAbout =
    Boolean(profile?.about_text) ||
    (profile?.about_paragraphs?.length ?? 0) > 0 ||
    Boolean(profile?.career_objective) ||
    (profile?.about_highlights?.length ?? 0) > 0 ||
    snapshots.length > 0 ||
    languages.length > 0;

  if (!hasAbout) return null;

  const heading = profile?.about_heading?.trim() || `About ${profile?.full_name || 'Gowthaman D'}`;
  const eyebrow = profile?.about_intro?.trim() || 'Profile & Overview';

  return (
    <section id="about" className="pub-section pub-section-alt">
      <div className="container">
        <div className="section-heading">
          <span className="section-eyebrow">{eyebrow}</span>
          <h2>{heading}</h2>
          {profile?.career_info && <p className="muted">{profile.career_info}</p>}
        </div>

        <div className="about-grid">
          <div className="card about-main-card">
            {profile?.about_text && <p className="about-prose">{profile.about_text}</p>}

            {profile?.about_paragraphs?.map((para, idx) => (
              <p key={idx} className="about-prose" style={{ marginTop: '0.65rem' }}>
                {para}
              </p>
            ))}

            {profile?.career_objective && (
              <div className="objective-box">
                <div className="objective-header">
                  <Target size={17} className="text-royal" aria-hidden="true" />
                  <h3>Career Objective</h3>
                </div>
                <p>{profile.career_objective}</p>
              </div>
            )}
          </div>

          <div className="about-side-stack">
            {profile?.about_highlights && profile.about_highlights.length > 0 && (
              <div className="card">
                <h3 className="card-subtitle">Key Highlights</h3>
                <ul className="highlight-list">
                  {profile.about_highlights.map((item, idx) => (
                    <li key={idx}>
                      <CheckCircle2 size={16} className="text-teal" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showLanguages && languages.length > 0 && (
              <div className="card" id="languages">
                <div className="card-title-icon">
                  <Globe2 size={18} className="text-violet" aria-hidden="true" />
                  <h3 className="card-subtitle">Languages</h3>
                </div>
                <div className="language-list">
                  {languages.map((lang) => (
                    <div key={lang.id} className="language-row">
                      <div>
                        <strong>{lang.name}</strong>
                        {lang.notes && <p className="muted-sm">{lang.notes}</p>}
                      </div>
                      <span className="soft-badge">{lang.proficiency}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {snapshots.length > 0 && (
          <div className="snapshot-cards-grid">
            {snapshots.map((snap) => {
              const Icon = getCategoryIcon(snap.icon);
              const isOpen = expandedSnapId === snap.id;
              return (
                <article
                  key={snap.id}
                  className="card snapshot-card"
                  style={{ borderTop: `3px solid ${snap.accent_color || '#2563eb'}` }}
                >
                  <div className="snapshot-head">
                    <span
                      className="skill-group-icon"
                      style={{
                        backgroundColor: `${snap.accent_color || '#2563eb'}18`,
                        color: snap.accent_color || '#2563eb',
                      }}
                    >
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3>{snap.title}</h3>
                  </div>
                  <p className="muted-sm" style={{ marginTop: '0.5rem' }}>
                    {snap.description}
                  </p>
                  {snap.expanded_details && (
                    <>
                      {isOpen && <p className="snapshot-details">{snap.expanded_details}</p>}
                      <button
                        type="button"
                        className="link-btn snapshot-toggle"
                        onClick={() => setExpandedSnapId(isOpen ? null : snap.id)}
                      >
                        {isOpen ? (
                          <>
                            <ChevronUp size={14} /> Less details
                          </>
                        ) : (
                          <>
                            <ChevronDown size={14} /> More details
                          </>
                        )}
                      </button>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
