import { useMemo, useState } from 'react';
import { Briefcase, Calendar, FileText, MapPin } from 'lucide-react';
import { formatDateRange } from '../../lib/validation';
import type { Category, Experience } from '../../types/portfolio';
import { CategoryBadge } from '../common/CategoryBadge';

interface ExperienceSectionProps {
  experiences: Experience[];
  categories: Category[];
  onOpenDocument?: (url: string, label: string) => void;
}

export function ExperienceSection({
  experiences,
  categories,
  onOpenDocument,
}: ExperienceSectionProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const usedCategories = useMemo(() => {
    const ids = new Set(experiences.map((e) => e.category_id).filter(Boolean));
    return categories.filter((c) => ids.has(c.id));
  }, [experiences, categories]);

  const filtered = useMemo(() => {
    if (selectedCategoryId === 'all') return experiences;
    return experiences.filter((e) => e.category_id === selectedCategoryId);
  }, [experiences, selectedCategoryId]);

  if (experiences.length === 0) return null;

  return (
    <section id="experience" className="pub-section">
      <div className="container">
        <div className="section-heading-row">
          <div className="section-heading">
            <span className="section-eyebrow">Career Journey</span>
            <h2>Professional Experience</h2>
          </div>

          {usedCategories.length > 1 && (
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${selectedCategoryId === 'all' ? 'is-active' : ''}`}
                onClick={() => setSelectedCategoryId('all')}
              >
                All ({experiences.length})
              </button>
              {usedCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-pill ${selectedCategoryId === cat.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategoryId(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="timeline-list">
          {filtered.map((exp) => {
            const cat = exp.category_id ? categoryMap.get(exp.category_id) : undefined;
            const dateLabel = formatDateRange(exp.start_date, exp.end_date, exp.is_current);

            return (
              <article key={exp.id} className="card timeline-card">
                <div className="timeline-header">
                  <div>
                    <div className="timeline-badges">
                      <CategoryBadge category={cat} fallbackLabel="Experience" />
                      <span className="soft-badge badge-royal">{exp.employment_type}</span>
                      {exp.is_current && <span className="soft-badge badge-teal">Current</span>}
                    </div>
                    <h3 className="timeline-role">{exp.title}</h3>
                    <div className="timeline-company">
                      <Briefcase size={15} aria-hidden="true" />
                      <span>{exp.company_name}</span>
                    </div>
                    {exp.company_description && (
                      <p className="muted-sm">{exp.company_description}</p>
                    )}
                  </div>

                  <div className="timeline-meta">
                    {dateLabel && (
                      <span className="meta-line">
                        <Calendar size={14} aria-hidden="true" />
                        <span>{dateLabel}</span>
                      </span>
                    )}
                    {exp.location && (
                      <span className="meta-line">
                        <MapPin size={14} aria-hidden="true" />
                        <span>{exp.location}</span>
                      </span>
                    )}
                  </div>
                </div>

                {exp.description && <p className="card-prose">{exp.description}</p>}

                {exp.responsibilities.length > 0 && (
                  <div className="detail-block">
                    <h4>Key Responsibilities</h4>
                    <ul className="bullet-list">
                      {exp.responsibilities.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {exp.achievements.length > 0 && (
                  <div className="detail-block">
                    <h4>Key Achievements</h4>
                    <ul className="bullet-list achievements-list">
                      {exp.achievements.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {exp.skills_used.length > 0 && (
                  <div className="tag-row">
                    {exp.skills_used.map((skill, idx) => (
                      <span key={idx} className="tech-tag">
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                {exp.supporting_documents && exp.supporting_documents.length > 0 && (
                  <div className="doc-link-row">
                    {exp.supporting_documents.map((doc, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenDocument?.(doc.url, doc.name)}
                      >
                        <FileText size={14} />
                        <span>{doc.name || 'Supporting Document'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
