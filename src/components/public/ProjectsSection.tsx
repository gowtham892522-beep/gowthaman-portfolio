import { useMemo, useState } from 'react';
import { ExternalLink, Github } from 'lucide-react';
import { formatDateRange } from '../../lib/validation';
import type { Category, Project } from '../../types/portfolio';
import { CategoryBadge } from '../common/CategoryBadge';

interface ProjectsSectionProps {
  projects: Project[];
  categories: Category[];
}

export function ProjectsSection({ projects, categories }: ProjectsSectionProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const usedCategories = useMemo(() => {
    const ids = new Set(projects.map((p) => p.category_id).filter(Boolean));
    return categories.filter((c) => ids.has(c.id));
  }, [projects, categories]);

  const filtered = useMemo(() => {
    if (selectedCategoryId === 'all') return projects;
    return projects.filter((p) => p.category_id === selectedCategoryId);
  }, [projects, selectedCategoryId]);

  if (projects.length === 0) return null;

  return (
    <section id="projects" className="pub-section pub-section-alt">
      <div className="container">
        <div className="section-heading-row">
          <div className="section-heading">
            <span className="section-eyebrow">Applied Work & Outcomes</span>
            <h2>Projects</h2>
          </div>

          {usedCategories.length > 1 && (
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${selectedCategoryId === 'all' ? 'is-active' : ''}`}
                onClick={() => setSelectedCategoryId('all')}
              >
                All ({projects.length})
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

        <div className="cards-grid-2">
          {filtered.map((proj) => {
            const cat = proj.category_id ? categoryMap.get(proj.category_id) : undefined;
            const dateRange =
              proj.duration?.trim() || formatDateRange(proj.start_date, proj.end_date, false);

            return (
              <article key={proj.id} className="card project-card">
                {proj.image_url && (
                  <div className="project-image-wrap">
                    <img src={proj.image_url} alt={proj.title} className="project-image" />
                  </div>
                )}

                <div className="project-body">
                  <div className="project-top-row">
                    <CategoryBadge category={cat} fallbackLabel="Projects" />
                    {dateRange && <span className="muted-sm">{dateRange}</span>}
                  </div>

                  <h3>{proj.title}</h3>
                  {proj.role && (
                    <p className="muted-sm" style={{ fontWeight: 600, marginBottom: '0.35rem' }}>
                      Role: {proj.role}
                    </p>
                  )}
                  {proj.description && <p className="card-prose">{proj.description}</p>}

                  {proj.objectives && (
                    <div className="project-detail">
                      <strong>Objectives:</strong> {proj.objectives}
                    </div>
                  )}
                  {proj.responsibilities && (
                    <div className="project-detail">
                      <strong>Responsibilities:</strong> {proj.responsibilities}
                    </div>
                  )}
                  {proj.outcome && (
                    <div className="project-outcome">
                      <strong>Outcome:</strong> {proj.outcome}
                    </div>
                  )}

                  {proj.tools_used.length > 0 && (
                    <div className="tag-row">
                      {proj.tools_used.map((tool, idx) => (
                        <span key={idx} className="tech-tag">
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}

                  {(proj.project_url || proj.github_url) && (
                    <div className="project-links">
                      {proj.project_url && (
                        <a
                          href={proj.project_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <ExternalLink size={14} />
                          <span>Live Project</span>
                        </a>
                      )}
                      {proj.github_url && (
                        <a
                          href={proj.github_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <Github size={14} />
                          <span>Repository</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
