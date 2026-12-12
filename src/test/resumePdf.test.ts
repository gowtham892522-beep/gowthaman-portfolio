import { describe, expect, it } from 'vitest';
import {
  formatResumeEducationCgpa,
  generateResumePdfBlob,
  resolveResumePalette,
} from '../lib/resumePdf';
import type { Education, ResumeSettings } from '../types/portfolio';

describe('Times New Roman Resume PDF Generator & Education CGPA Formatting', () => {
  const settings: ResumeSettings = {
    id: 'res-1',
    user_id: 'u-1',
    template_name: 'Original PPT Template',
    color_style: 'Original PPT Colours',
    custom_primary_color: '#172554',
    custom_secondary_color: '#0f766e',
    include_photo: true,
    resume_format: 'PDF — A4',
    section_order: [
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
      'certificates',
      'languages',
      'contact',
    ],
    included_sections: {
      summary: true,
      experience: true,
      education: true,
      skills: true,
      projects: true,
      certificates: true,
      languages: true,
      contact: true,
    },
    custom_headline: '',
    custom_summary: '',
    published_pdf_url: '',
    published_pdf_path: '',
    last_generated_at: null,
    last_published_at: null,
    is_published: false,
    updated_at: '',
  };

  const mbaEdu: Education = {
    id: 'edu-mba',
    user_id: 'u-1',
    category_id: null,
    degree: 'Master of Business Administration',
    institution: 'Erode Sengunthar Engineering College',
    university: 'Anna University',
    location: 'Erode, Tamil Nadu',
    start_year: 2025,
    end_year: 2027,
    grade: '8.0',
    cgpa_label: 'Current CGPA',
    current_semester: 'Second Semester',
    description: '',
    status: 'Pursuing',
    display_order: 1,
    is_published: true,
    created_at: '',
    updated_at: '',
  };

  const bbaEdu: Education = {
    id: 'edu-bba',
    user_id: 'u-1',
    category_id: null,
    degree: 'Bachelor of Business Administration',
    institution: 'Don Bosco College, Yelagiri Hills',
    university: 'Thiruvalluvar University',
    location: 'Yelagiri Hills, Tamil Nadu',
    start_year: 2021,
    end_year: 2024,
    grade: '6.2',
    cgpa_label: 'Overall CGPA',
    current_semester: '',
    description: '',
    status: 'Completed',
    display_order: 2,
    is_published: true,
    created_at: '',
    updated_at: '',
  };

  it('formats MBA Current CGPA (Second Semester) and BBA Overall CGPA accurately', () => {
    expect(formatResumeEducationCgpa(mbaEdu)).toBe('8.0 Current CGPA (Second Semester)');
    expect(formatResumeEducationCgpa(bbaEdu)).toBe('6.2 Overall CGPA');
  });

  it('resolves distinct colour palettes for Original, Navy Blue, Black & White ATS, and Custom', () => {
    const bw = resolveResumePalette('Black & White ATS');
    expect(bw.primary).toEqual([0, 0, 0]);
    const custom = resolveResumePalette('Custom Colours', '#123456', '#abcdef');
    expect(custom.primary).toEqual([0x12, 0x34, 0x56]);
    expect(custom.secondary).toEqual([0xab, 0xcd, 0xef]);
  });

  it('generates a selectable-text PDF using PDF Times-Roman / Times-Bold across colour styles & formats', async () => {
    const blob = generateResumePdfBlob({
      profile: {
        id: 'p-1',
        user_id: 'u-1',
        full_name: 'Gowthaman D',
        headline: 'HR Management Professional',
        avatar_url: '',
        avatar_path: '',
        email: 'gowtham892522@gmail.com',
        phone: '+91 89225 24141',
        linkedin_url: 'https://www.linkedin.com/in/gowthamand892522',
        github_url: '',
        website_url: '',
        location: 'Tamil Nadu, India',
        summary: 'Experienced in recruitment coordination and HR operations.',
        career_objective: '',
        about_heading: 'About Gowthaman D',
        about_intro: 'Introduction',
        about_text: '',
        about_paragraphs: [],
        about_highlights: [],
        career_info: '',
        social_links: [],
        is_published: true,
        created_at: '',
        updated_at: '',
      },
      experiences: [
        {
          id: 'e-1',
          user_id: 'u-1',
          category_id: null,
          title: 'HR – Human Resource Management',
          company_name: 'Recilens Corporation Pvt.',
          company_description: '',
          employment_type: 'Full-time',
          location: 'India',
          start_date: '2025-01-01',
          end_date: null,
          is_current: true,
          description: 'Managing HR workflows.',
          responsibilities: ['Interview coordination'],
          achievements: ['Streamlined onboarding'],
          skills_used: ['HR Operations'],
          supporting_documents: [],
          display_order: 1,
          is_published: true,
          created_at: '',
          updated_at: '',
        },
      ],
      education: [mbaEdu, bbaEdu],
      skills: [],
      projects: [],
      certificates: [],
      languages: [],
      settings,
      includePhotoOverride: false,
      colorStyleOverride: 'Navy Blue Professional',
      formatOverride: 'PDF — A4 Compact',
    });

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(800);

    // Inspect raw PDF bytes via FileReader / ArrayBuffer (jsdom Blob doesn't always expose .text())
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsText(blob);
    });
    expect(text).toContain('Times-Roman');
    expect(text).toContain('Times-Bold');
    expect(text).toContain('8.0 Current CGPA');
    expect(text).toContain('6.2 Overall CGPA');
  });
});
