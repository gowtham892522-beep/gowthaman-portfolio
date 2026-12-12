import { useMemo } from 'react';
import { getCategoryIcon } from '../../lib/iconMap';
import type { Category, Skill } from '../../types/portfolio';

interface SkillsSectionProps {
  skills: Skill[];
  categories: Category[];
}

export function SkillsSection({ skills, categories }: SkillsSectionProps) {
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const grouped = useMemo(() => {
    const groups = new Map<string, { category: Category | null; items: Skill[] }>();
    skills.forEach((skill) => {
      const cat = skill.category_id ? categoryMap.get(skill.category_id) ?? null : null;
      const key = cat ? cat.id : 'uncategorized';
      if (!groups.has(key)) {
        groups.set(key, { category: cat, items: [] });
      }
      groups.get(key)!.items.push(skill);
    });
    return Array.from(groups.values());
  }, [skills, categoryMap]);

  if (skills.length === 0) return null;

  return (
    <section id="skills" className="pub-section pub-section-alt">
      <div className="container">
        <div className="section-heading">
          <span className="section-eyebrow">Core Competencies</span>
          <h2>Skills & Expertise</h2>
        </div>

        <div className="skills-groups-grid">
          {grouped.map((group) => {
            const color = group.category?.colour || '#2563eb';
            const Icon = getCategoryIcon(group.category?.icon || 'Sparkles');
            return (
              <div key={group.category?.id || 'general'} className="card skill-group-card">
                <div className="skill-group-header">
                  <span
                    className="skill-group-icon"
                    style={{ backgroundColor: `${color}15`, color }}
                  >
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h3>{group.category?.name || 'General Skills'}</h3>
                    {group.category?.description && (
                      <p className="muted-sm">{group.category.description}</p>
                    )}
                  </div>
                </div>

                <div className="skill-items-list">
                  {group.items.map((skill) => (
                    <div key={skill.id} className="skill-item">
                      <div className="skill-item-top">
                        <strong>{skill.name}</strong>
                        <span className="soft-badge">{skill.proficiency_level}</span>
                      </div>
                      <div className="skill-bar-track" aria-hidden="true">
                        <div
                          className="skill-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(5, skill.proficiency_percent))}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      {skill.description && <p className="muted-sm">{skill.description}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
