import { useMemo } from 'react';
import { GraduationCap, MapPin } from 'lucide-react';
import type { Category, Education } from '../../types/portfolio';
import { CategoryBadge } from '../common/CategoryBadge';

interface EducationSectionProps {
  education: Education[];
  categories: Category[];
}

export function formatEducationCgpa(edu: Education): string {
  if (!edu.grade) return '';
  const label = edu.cgpa_label?.trim() || 'CGPA';
  const sem = edu.current_semester?.trim();
  return sem ? `${edu.grade} ${label} (${sem})` : `${edu.grade} ${label}`;
}

export function EducationSection({ education, categories }: EducationSectionProps) {
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  if (education.length === 0) return null;

  return (
    <section id="education" className="pub-section">
      <div className="container">
        <div className="section-heading">
          <span className="section-eyebrow">Academic Background</span>
          <h2>Education</h2>
        </div>

        <div className="cards-grid-2">
          {education.map((edu) => {
            const cat = edu.category_id ? categoryMap.get(edu.category_id) : undefined;
            const years = edu.end_year
              ? `${edu.start_year} – ${edu.end_year}`
              : `${edu.start_year} – ${edu.status}`;
            const cgpaDisplay = formatEducationCgpa(edu);

            return (
              <article key={edu.id} className="card edu-card">
                <div className="edu-top">
                  <div className="edu-badges">
                    <CategoryBadge category={cat} fallbackLabel="Education" />
                    <span className="soft-badge badge-navy">{edu.status}</span>
                  </div>
                  <span className="edu-years">{years}</span>
                </div>

                <h3 className="edu-degree">{edu.degree}</h3>
                <div className="edu-inst">
                  <GraduationCap size={16} aria-hidden="true" />
                  <span>{edu.institution}</span>
                </div>
                {edu.university && <p className="muted-sm">{edu.university}</p>}

                <div className="edu-meta">
                  {edu.location && (
                    <span className="meta-line">
                      <MapPin size={14} aria-hidden="true" />
                      <span>{edu.location}</span>
                    </span>
                  )}
                  {cgpaDisplay && (
                    <span className="soft-badge badge-teal">{cgpaDisplay}</span>
                  )}
                </div>

                {edu.description && <p className="card-prose">{edu.description}</p>}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
