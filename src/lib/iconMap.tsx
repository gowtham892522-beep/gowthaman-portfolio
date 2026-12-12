import {
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Code2,
  Compass,
  FileText,
  Folder,
  FolderKanban,
  Globe,
  GraduationCap,
  HeartHandshake,
  Laptop,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  GraduationCap,
  Briefcase,
  Building2,
  Award,
  FolderKanban,
  Sparkles,
  Trophy,
  BookOpen,
  HeartHandshake,
  FileText,
  Users,
  Target,
  BarChart3,
  Laptop,
  MessageSquare,
  Layers,
  ShieldCheck,
  Globe,
  Code2,
  Compass,
  Folder,
};

export const CATEGORY_ICON_OPTIONS = Object.keys(CATEGORY_ICON_MAP);

export const CATEGORY_COLOR_PRESETS = [
  { name: 'Navy', hex: '#1e3a8a' },
  { name: 'Royal Blue', hex: '#2563eb' },
  { name: 'Teal', hex: '#0d9488' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Slate', hex: '#0f172a' },
  { name: 'Emerald', hex: '#059669' },
];

export function getCategoryIcon(iconName: string): LucideIcon {
  return CATEGORY_ICON_MAP[iconName] || Folder;
}
