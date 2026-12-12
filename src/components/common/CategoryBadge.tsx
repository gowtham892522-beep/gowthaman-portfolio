import { getCategoryIcon } from '../../lib/iconMap';
import type { Category } from '../../types/portfolio';

interface CategoryBadgeProps {
  category?: Category | null;
  fallbackLabel?: string;
}

export function CategoryBadge({ category, fallbackLabel }: CategoryBadgeProps) {
  if (!category && !fallbackLabel) return null;
  const label = category?.name || fallbackLabel || 'General';
  const color = category?.colour || '#2563eb';
  const Icon = getCategoryIcon(category?.icon || 'Folder');

  return (
    <span
      className="category-pill"
      style={{
        borderColor: `${color}33`,
        backgroundColor: `${color}12`,
        color,
      }}
    >
      <Icon size={13} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
