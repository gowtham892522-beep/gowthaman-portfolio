import { getCategoryIcon } from '../../lib/iconMap';
import type { Category } from '../../types/portfolio';

interface CategoryDirectoryBarProps {
  categories: Category[];
  activeCategorySlug: string | null;
  onSelectCategory: (category: Category | null) => void;
}

export function CategoryDirectoryBar({
  categories,
  activeCategorySlug,
  onSelectCategory,
}: CategoryDirectoryBarProps) {
  if (categories.length === 0) return null;

  return (
    <section className="category-directory-bar" aria-label="Browse portfolio categories">
      <div className="container">
        <div className="category-directory-inner">
          <span className="directory-label">Explore Categories:</span>
          <div className="directory-pills">
            <button
              type="button"
              className={`directory-pill ${activeCategorySlug === null ? 'is-active' : ''}`}
              onClick={() => onSelectCategory(null)}
            >
              All Sections
            </button>
            {categories.map((cat) => {
              const Icon = getCategoryIcon(cat.icon);
              const isSelected = activeCategorySlug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`directory-pill ${isSelected ? 'is-active' : ''}`}
                  style={
                    isSelected
                      ? { backgroundColor: cat.colour, borderColor: cat.colour, color: '#ffffff' }
                      : { borderColor: `${cat.colour}40` }
                  }
                  onClick={() => onSelectCategory(isSelected ? null : cat)}
                  title={cat.description || cat.name}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
