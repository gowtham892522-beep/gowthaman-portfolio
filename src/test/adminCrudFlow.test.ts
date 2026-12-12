import { beforeEach, describe, expect, it } from 'vitest';
import { localAuthApi, localPortfolioApi, type LocalTableName } from '../lib/localPortfolioDb';
import { FIXED_ADMIN_EMAIL } from '../lib/passwordPolicy';
import {
  adminFetchTable,
  adminFetchTrashedTable,
  adminInsertRow,
  adminPermanentDeleteRow,
  adminRestoreRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  checkCategoryUsage,
  fetchPublicPortfolio,
  reassignCategoryRecords,
  submitContactMessage,
  type TrashableTable,
} from '../services/portfolioService';
import type {
  Category,
  Certificate,
  Education,
  Experience,
  Language,
  ProfessionalSnapshot,
  Project,
  Skill,
} from '../types/portfolio';

describe('Universal Admin CRUD, Persistence, Soft-Delete Trash & Recovery across All Modules', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('provisions single fixed owner account (gowtham892522@gmail.com) and persists login', async () => {
    const setupRes = await localAuthApi.setupInitialPassword('Gowtham@123');
    expect(setupRes.ok).toBe(true);
    expect(localAuthApi.getActiveOwner()?.email).toBe(FIXED_ADMIN_EMAIL);

    // Reject second account setup or wrong email
    const dupSetup = await localAuthApi.setupInitialPassword('Other@1234');
    expect(dupSetup.ok).toBe(false);

    localAuthApi.signOut();
    expect(localAuthApi.getActiveOwner()).toBeNull();

    const wrongEmail = await localAuthApi.signIn('attacker@example.com', 'Gowtham@123');
    expect(wrongEmail.ok).toBe(false);

    const validLogin = await localAuthApi.signIn(FIXED_ADMIN_EMAIL, 'Gowtham@123');
    expect(validLogin.ok).toBe(true);
  });

  it('supports Add, View, Edit-single-field without duplicates, Soft-Delete, Restore & Permanent Delete across every module', async () => {
    const modules: {
      table: TrashableTable;
      createPayload: Record<string, unknown>;
      editField: string;
      editValue: unknown;
      preservedField: string;
      preservedValue: unknown;
    }[] = [
      {
        table: 'experiences',
        createPayload: {
          title: 'HR Analyst',
          company_name: 'Test Corp',
          employment_type: 'Full-time',
          start_date: '2025-02-01',
          is_current: true,
          is_published: true,
          display_order: 99,
        },
        editField: 'title',
        editValue: 'Senior HR Analyst',
        preservedField: 'company_name',
        preservedValue: 'Test Corp',
      },
      {
        table: 'skills',
        createPayload: {
          name: 'Workday HRIS',
          proficiency_level: 'Advanced',
          proficiency_percent: 85,
          is_active: true,
          is_published: true,
          display_order: 99,
        },
        editField: 'name',
        editValue: 'Workday HCM',
        preservedField: 'proficiency_percent',
        preservedValue: 85,
      },
      {
        table: 'education',
        createPayload: {
          degree: 'PG Diploma in HR',
          institution: 'Test Institute',
          start_year: 2024,
          end_year: 2025,
          grade: '9.1',
          cgpa_label: 'Overall CGPA',
          status: 'Completed',
          is_published: true,
          display_order: 99,
        },
        editField: 'grade',
        editValue: '9.4',
        preservedField: 'institution',
        preservedValue: 'Test Institute',
      },
      {
        table: 'projects',
        createPayload: {
          title: 'Campus Recruitment Automation',
          role: 'Project Lead',
          duration: 'Jan–Mar 2026',
          description: 'Automated scheduling.',
          tools_used: ['Excel'],
          is_published: true,
          display_order: 99,
        },
        editField: 'role',
        editValue: 'HR Operations Lead',
        preservedField: 'duration',
        preservedValue: 'Jan–Mar 2026',
      },
      {
        table: 'certificates',
        createPayload: {
          title: 'SHRM Essentials',
          issuing_organization: 'SHRM',
          pdf_url: '/assets/nptel-international-hr-management.pdf',
          is_published: true,
          display_order: 99,
        },
        editField: 'issuing_organization',
        editValue: 'SHRM India',
        preservedField: 'title',
        preservedValue: 'SHRM Essentials',
      },
      {
        table: 'languages',
        createPayload: {
          name: 'Hindi',
          proficiency: 'Limited Working',
          is_published: true,
          display_order: 99,
        },
        editField: 'proficiency',
        editValue: 'Professional Working',
        preservedField: 'name',
        preservedValue: 'Hindi',
      },
      {
        table: 'professional_snapshots',
        createPayload: {
          title: 'People Analytics',
          description: 'Dashboarding HR metrics.',
          expanded_details: 'Built turnover KPI sheets.',
          icon: 'BarChart3',
          accent_color: '#2563eb',
          is_published: true,
          display_order: 99,
        },
        editField: 'title',
        editValue: 'HR & People Analytics',
        preservedField: 'description',
        preservedValue: 'Dashboarding HR metrics.',
      },
      {
        table: 'categories',
        createPayload: {
          name: 'Awards & Honors',
          slug: 'awards-honors',
          description: 'Academic and workplace awards.',
          icon: 'Trophy',
          colour: '#d97706',
          module_scope: 'achievement',
          is_active: true,
          is_published: true,
          display_order: 99,
        },
        editField: 'name',
        editValue: 'Awards & Recognitions',
        preservedField: 'slug',
        preservedValue: 'awards-honors',
      },
    ];

    for (const mod of modules) {
      const beforeCount = (await adminFetchTable(mod.table as LocalTableName)).length;
      const created = await adminInsertRow<Record<string, unknown>>(
        mod.table as LocalTableName,
        mod.createPayload
      );
      const id = String(created.id);

      // Edit 1 field without creating duplicates
      await adminUpdateRow(mod.table as LocalTableName, id, { [mod.editField]: mod.editValue });
      const afterEditRows = await adminFetchTable<Record<string, unknown>>(mod.table as LocalTableName);
      expect(afterEditRows.length).toBe(beforeCount + 1);
      const found = afterEditRows.find((r) => r.id === id);
      expect(found?.[mod.editField]).toBe(mod.editValue);
      expect(found?.[mod.preservedField]).toBe(mod.preservedValue);

      // Soft delete -> disappears from active & public, appears in Trash
      await adminSoftDeleteRow(mod.table, id);
      const afterDeleteRows = await adminFetchTable<Record<string, unknown>>(mod.table as LocalTableName);
      expect(afterDeleteRows.some((r) => r.id === id)).toBe(false);
      const trashed = await adminFetchTrashedTable<Record<string, unknown>>(mod.table);
      expect(trashed.some((r) => r.id === id)).toBe(true);

      // Restore -> returns from Trash
      await adminRestoreRow(mod.table, id);
      const afterRestore = await adminFetchTable<Record<string, unknown>>(mod.table as LocalTableName);
      expect(afterRestore.some((r) => r.id === id)).toBe(true);

      // Permanent delete
      await adminPermanentDeleteRow(mod.table as LocalTableName, id);
      const afterPerm = await adminFetchTable<Record<string, unknown>>(mod.table as LocalTableName);
      expect(afterPerm.some((r) => r.id === id)).toBe(false);
    }

    // Touch typed imports so TS verifies module coverage
    const pub = await fetchPublicPortfolio();
    expect(pub.experiences as Experience[]).toBeDefined();
    expect(pub.skills as Skill[]).toBeDefined();
    expect(pub.education as Education[]).toBeDefined();
    expect(pub.projects as Project[]).toBeDefined();
    expect(pub.certificates as Certificate[]).toBeDefined();
    expect(pub.languages as Language[]).toBeDefined();
    expect(pub.snapshots as ProfessionalSnapshot[]).toBeDefined();
    expect(pub.categories as Category[]).toBeDefined();
  });

  it('protects categories with associated records via usage check and reassignment', async () => {
    const cats = await adminFetchTable<Category>('categories');
    const expCat = cats.find((c) => c.slug === 'experience')!;
    const targetCat = cats.find((c) => c.id !== expCat.id)!;

    const usage = await checkCategoryUsage(expCat.id);
    expect(usage.experiences).toBeGreaterThanOrEqual(1);

    await reassignCategoryRecords(expCat.id, targetCat.id);
    const usageAfter = await checkCategoryUsage(expCat.id);
    expect(usageAfter.total).toBe(0);
  });

  it('saves contact submissions, auto-creates Admin notifications, and enforces rate limit', async () => {
    const res = await submitContactMessage({
      sender_name: 'Gowthaman Visitor',
      sender_email: 'visitor@example.com',
      subject: 'Internship Opportunity',
      message: 'I would like to discuss a possible opportunity.',
    });
    expect(res.id).toBeTruthy();

    const notifs = localPortfolioApi.fetchTable<{ title: string; related_submission_id?: string }>(
      'notifications',
      'created_at',
      false
    );
    expect(notifs[0].title).toBe('New Contact Message Received!');
    expect(notifs[0].related_submission_id).toBe(res.id);

    // Rate limit allows up to 5 within 15 minutes, blocks 6th
    for (let i = 0; i < 4; i += 1) {
      await submitContactMessage({
        sender_name: 'Gowthaman Visitor',
        sender_email: 'visitor@example.com',
        subject: `Follow-up ${i}`,
        message: 'Checking availability.',
      });
    }
    await expect(
      submitContactMessage({
        sender_name: 'Gowthaman Visitor',
        sender_email: 'visitor@example.com',
        subject: '6th spam attempt',
        message: 'Should be rate limited.',
      })
    ).rejects.toThrow(/Too many enquiries/i);
  });
});
