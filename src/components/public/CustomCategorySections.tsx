import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { getCategoryIcon } from '../../lib/iconMap';
import type { Category, CustomContent } from '../../types/portfolio';
import { CategoryBadge } from '../common/CategoryBadge';

interface CustomCategorySectionsProps {
  categories: Category[];
  customContents: CustomContent[];
  activeCategorySlug: string | null;
}

export function CustomCategorySections({
  categories,
  customContents,
  activeCategorySlug,
}: CustomCategorySectionsProps) {
  const sections = useMemo(() => {
    const grouped = new Map<string, { category: Category; items: CustomContent[] }>();
    const catMap = new Map(categories.map((c) => [c.id, c]));

    customContents.forEach((item) => {
      const cat = catMap.get(item.category_id);
      if (!cat) return;
      if (activeCategorySlug && cat.slug !== activeCategorySlug) return;
      if (!grouped.has(cat.id)) {
        grouped.set(cat.id, { category: cat, items: [] });
      }
      grouped.get(cat.id)!.items.push(item);
    });

    return Array.from(grouped.values()).sort(
      (a, b) => a.category.display_order - b.category.display_order
    );
  }, [categories, customContents, activeCategorySlug]);

  if (sections.length === 0) return null;

  return (
    <section id="custom-categories" className="pub-section pub-section-alt">
      <div className="container">
        {sections.map(({ category, items }) => {
          const Icon = getCategoryIcon(category.icon);
          return (
            <div key={category.id} id={`cat-${category.slug}`} className="custom-cat-block">
              <div className="section-heading">
                <span className="section-eyebrow" style={{ color: category.colour }}>
                  <Icon size={14} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                  {category.name}
                </span>
                <h2>{category.name}</h2>
                {category.description && <p className="muted">{category.description}</p>}
              </div>

              <div className="cards-grid-2">
                {items.map((item) => (
                  <article key={item.id} className="card">
                    <div className="project-top-row">
                      <CategoryBadge category={category} />
                      {item.date_label && <span className="muted-sm">{item.date_label}</span>}
                    </div>
                    <h3>{item.title}</h3>
                    {(item.subtitle || item.organization) && (
                      <p className="muted-sm">
                        {[item.subtitle, item.organization].filter(Boolean).join(' • ')}
                      </p>
                    )}
                    {item.description && <p className="card-prose">{item.description}</p>}

                    {item.tags.length > 0 && (
                      <div className="tag-row">
                        {item.tags.map((tag, idx) => (
                          <span key={idx} className="tech-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {item.external_url && (
                      <div className="project-links">
                        <a
                          href={item.external_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <ExternalLink size={14} />
                          <span>View Reference</span>
                        </a>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
