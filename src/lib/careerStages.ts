import type { CareerStage, PortfolioSectionKey } from '../types/portfolio';

export interface CareerStageRecommendation {
  stage: CareerStage;
  tagline: string;
  recommendedSummary: string;
  recommendedSections: string[];
  suggestedOrder: PortfolioSectionKey[];
}

export const CAREER_STAGE_RECOMMENDATIONS: Record<CareerStage, CareerStageRecommendation> = {
  Student: {
    stage: 'Student',
    tagline: 'Academic foundation, hands-on projects & internships',
    recommendedSummary: 'Education, Projects, Skills, Internships, and Certifications.',
    recommendedSections: ['Education', 'Projects', 'Skills', 'Internships', 'Certifications'],
    suggestedOrder: [
      'about',
      'education',
      'projects',
      'skills',
      'experience',
      'certificates',
      'custom',
      'languages',
      'contact',
    ],
  },
  Fresher: {
    stage: 'Fresher',
    tagline: 'Job-ready credentials, practical exposure & entry-level impact',
    recommendedSummary: 'Education, Skills, Certifications, Projects, and Entry-level Experience.',
    recommendedSections: [
      'Education',
      'Skills',
      'Certifications',
      'Projects',
      'Entry-level Experience',
    ],
    suggestedOrder: [
      'about',
      'experience',
      'education',
      'skills',
      'certificates',
      'projects',
      'custom',
      'languages',
      'contact',
    ],
  },
  Experienced: {
    stage: 'Experienced',
    tagline: 'Proven role impact, measurable achievements & domain depth',
    recommendedSummary: 'Professional Experience, Achievements, Skills, Projects, and Certifications.',
    recommendedSections: [
      'Professional Experience',
      'Achievements',
      'Skills',
      'Projects',
      'Certifications',
    ],
    suggestedOrder: [
      'about',
      'experience',
      'skills',
      'projects',
      'certificates',
      'custom',
      'education',
      'languages',
      'contact',
    ],
  },
  Professional: {
    stage: 'Professional',
    tagline: 'Executive trajectory, leadership & strategic outcomes',
    recommendedSummary: 'Career History, Leadership, Achievements, Projects, and Advanced Skills.',
    recommendedSections: [
      'Career History',
      'Leadership',
      'Achievements',
      'Projects',
      'Advanced Skills',
    ],
    suggestedOrder: [
      'about',
      'experience',
      'custom',
      'projects',
      'skills',
      'certificates',
      'education',
      'languages',
      'contact',
    ],
  },
};

export const SECTION_LABELS: Record<PortfolioSectionKey, string> = {
  about: 'About & Summary',
  experience: 'Work Experience',
  skills: 'Skills & Competencies',
  education: 'Education',
  projects: 'Projects & Case Studies',
  certificates: 'Verified Certificates',
  languages: 'Languages',
  custom: 'Custom Category Sections',
  contact: 'Contact & Inquiry',
};

export const DEFAULT_VISIBLE_SECTIONS: Record<PortfolioSectionKey, boolean> = {
  about: true,
  experience: true,
  skills: true,
  education: true,
  projects: true,
  certificates: true,
  languages: true,
  custom: true,
  contact: true,
};

export const DEFAULT_SECTION_ORDER: PortfolioSectionKey[] = [
  'about',
  'experience',
  'skills',
  'education',
  'projects',
  'certificates',
  'languages',
  'custom',
  'contact',
];
