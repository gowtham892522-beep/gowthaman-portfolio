import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import migration007Sql from '../../supabase/migrations/007_visitor_retention_and_cleanup.sql?raw';
import migration008Sql from '../../supabase/migrations/008_fix_visitor_delete_all_predicate.sql?raw';
import { VisitedListManager } from '../components/admin/modules/VisitedListManager';
import { ToastContainer } from '../components/common/ToastContainer';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { localAuthApi, localPortfolioApi } from '../lib/localPortfolioDb';
import {
  adminExecuteVisitorCleanup,
  adminFetchVisitorEvents,
  adminFetchVisitorRetentionStatus,
  adminPreviewVisitorCleanup,
  adminUpdateVisitorRetention,
  submitContactMessage,
} from '../services/portfolioService';

function seedTimedVisitorEvents() {
  const now = Date.now();
  const makeDate = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();

  localPortfolioApi.insertRow('visitor_events', {
    anonymous_visitor_id: 'anon-test-45d-0001',
    page_path: '/',
    section_name: 'Home',
    device_category: 'Desktop',
    browser_category: 'Chrome',
    referral_source: 'Direct',
    visited_at: makeDate(45),
  });
  localPortfolioApi.insertRow('visitor_events', {
    anonymous_visitor_id: 'anon-test-35d-0002',
    page_path: '/#projects',
    section_name: 'Projects',
    device_category: 'Mobile',
    browser_category: 'Safari',
    referral_source: 'linkedin.com',
    visited_at: makeDate(35),
  });
  localPortfolioApi.insertRow('visitor_events', {
    anonymous_visitor_id: 'anon-test-20d-0003',
    page_path: '/#experience',
    section_name: 'Experience',
    device_category: 'Desktop',
    browser_category: 'Edge',
    referral_source: 'Direct',
    visited_at: makeDate(20),
  });
  localPortfolioApi.insertRow('visitor_events', {
    anonymous_visitor_id: 'anon-test-5d-0004',
    page_path: '/#certificates',
    section_name: 'Certificates',
    device_category: 'Tablet',
    browser_category: 'Firefox',
    referral_source: 'Direct',
    visited_at: makeDate(5),
  });
}

describe('Visitor Analytics Automatic Retention & Custom Delete', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('executes automatic 30-day retention cleanup while preserving recent visits and unrelated tables', async () => {
    seedTimedVisitorEvents();
    await submitContactMessage({
      sender_name: 'Recruiter One',
      sender_email: 'recruiter@example.com',
      subject: 'HR Interview',
      message: 'We would like to schedule an interview.',
    });

    const expBefore = localPortfolioApi.fetchTable('experiences').length;
    const certBefore = localPortfolioApi.fetchTable('certificates').length;
    const msgBefore = localPortfolioApi.fetchTable('contact_submissions').length;

    const statusBefore = await adminFetchVisitorRetentionStatus();
    expect(statusBefore.settings.retention_days).toBe(30);
    expect(statusBefore.settings.auto_cleanup_enabled).toBe(true);

    const cleanupRes = localPortfolioApi.runScheduledRetentionCleanup();
    expect(cleanupRes.skipped).toBe(false);
    expect(cleanupRes.deleted_count).toBe(2); // 45d and 35d deleted; 20d and 5d retained

    const remaining = await adminFetchVisitorEvents();
    expect(remaining.length).toBe(2);

    // Unrelated portfolio & enquiry records remain intact
    expect(localPortfolioApi.fetchTable('experiences').length).toBe(expBefore);
    expect(localPortfolioApi.fetchTable('certificates').length).toBe(certBefore);
    expect(localPortfolioApi.fetchTable('contact_submissions').length).toBe(msgBefore);
  });

  it('applies custom retention period updates cleanly to subsequent scheduled cleanups', async () => {
    seedTimedVisitorEvents();

    await adminUpdateVisitorRetention(15, true);
    const updated = await adminFetchVisitorRetentionStatus();
    expect(updated.settings.retention_days).toBe(15);

    const cleanupRes = localPortfolioApi.runScheduledRetentionCleanup();
    expect(cleanupRes.deleted_count).toBe(3); // 45d, 35d, and 20d deleted; 5d retained

    const remaining = await adminFetchVisitorEvents();
    expect(remaining.length).toBe(1);
    expect(remaining[0].anonymous_visitor_id).toBe('anon-test-5d-0004');
  });

  it('previews and executes custom days, custom before-date, and delete-all cleanly without touching other tables', async () => {
    seedTimedVisitorEvents();

    const preview10 = await adminPreviewVisitorCleanup('custom_days', 10);
    expect(preview10).toBe(3); // 45d, 35d, 20d

    const cutoffIso = new Date(Date.now() - 25 * 86_400_000).toISOString();
    const previewDate = await adminPreviewVisitorCleanup('custom_date', undefined, cutoffIso);
    expect(previewDate).toBe(2); // 45d, 35d

    const dateDeleteRes = await adminExecuteVisitorCleanup('custom_date', undefined, cutoffIso);
    expect(dateDeleteRes.deleted_count).toBe(2);
    expect((await adminFetchVisitorEvents()).length).toBe(2);

    const deleteAllRes = await adminExecuteVisitorCleanup('delete_all');
    expect(deleteAllRes.deleted_count).toBe(2);
    expect((await adminFetchVisitorEvents()).length).toBe(0);

    // Profile & skills still present
    expect(localPortfolioApi.fetchTable('profiles').length).toBe(1);
    expect(localPortfolioApi.fetchTable('skills').length).toBeGreaterThan(0);
  });

  it('renders retention controls, preview count, and Admin confirmation dialog inside VisitedListManager', async () => {
    await localAuthApi.setupInitialPassword('Gowtham@123');
    seedTimedVisitorEvents();

    render(
      <NotificationProvider>
        <AuthProvider>
          <ToastContainer />
          <VisitedListManager />
        </AuthProvider>
      </NotificationProvider>
    );

    expect(await screen.findByText(/Visitor Data Retention/i)).toBeInTheDocument();
    expect(screen.getByText(/Custom Delete \(visitor_events only\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Current Retention Days/i)).toBeInTheDocument();
    expect(screen.getByText(/Automatic Cleanup$/i)).toBeInTheDocument();
    expect(screen.getByText(/^ON$/)).toBeInTheDocument();
    expect(screen.getByText(/Cron Job Status/i)).toBeInTheDocument();
    expect(screen.getByText(/Active \(visitor-events-daily-retention/i)).toBeInTheDocument();
    expect(screen.getByText(/Last Cleanup Date/i)).toBeInTheDocument();
    expect(screen.getByText(/Last Deleted Record Count/i)).toBeInTheDocument();
    expect(screen.getByText(/Recent Cleanup History/i)).toBeInTheDocument();

    // Update retention preset to 60 days and save
    fireEvent.change(screen.getByLabelText(/Retention Preset/i), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Retention Setting/i }));
    expect(await screen.findByText(/Retention Updated/i)).toBeInTheDocument();

    // Trigger custom days preview (30 days -> 2 records match: 45d & 35d)
    fireEvent.click(screen.getByRole('button', { name: /Delete Older Than Days/i }));

    await waitFor(() => {
      expect(screen.getByText(/Confirm Visitor Analytics Deletion/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/2 visitor record\(s\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete 2 Record\(s\)/i }));
    expect(await screen.findByText(/Visitor Records Deleted/i)).toBeInTheDocument();
    expect(await screen.findByText(/Last Manual Deletion Result:/i)).toBeInTheDocument();
  });

  it('blocks non-admin access to retention settings, cleanup history, and custom delete controls', async () => {
    seedTimedVisitorEvents();
    // No admin session configured in localStorage -> isAdmin is false

    render(
      <NotificationProvider>
        <AuthProvider>
          <ToastContainer />
          <VisitedListManager />
        </AuthProvider>
      </NotificationProvider>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/Permission Denied/i);
    expect(screen.queryByLabelText(/Retention Preset/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete All Visitor Records/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Recent Cleanup History/i)).not.toBeInTheDocument();
  });

  it('calls Migration 007 Supabase RPC functions with exact names and propagates permission errors without localStorage fallback', async () => {
    vi.resetModules();
    const rpcMock = vi.fn(async (fnName: string, params?: Record<string, unknown>) => {
      if (fnName === 'admin_get_visitor_retention_status') {
        return {
          data: {
            settings: {
              id: 'ret-1',
              owner_user_id: 'owner-1',
              retention_days: 30,
              auto_cleanup_enabled: true,
              last_cleanup_at: '2026-12-12T02:15:00.000Z',
              last_cleanup_deleted_count: 4,
              last_cleanup_type: 'scheduled',
              updated_at: '2026-12-12T02:15:00.000Z',
            },
            logs: [],
            cron_scheduled: true,
            cron_expression: '15 2 * * *',
            next_scheduled_run_at: '2026-12-13T02:15:00.000Z',
          },
          error: null,
        };
      }
      if (fnName === 'admin_update_visitor_retention') {
        return {
          data: {
            id: 'ret-1',
            owner_user_id: 'owner-1',
            retention_days: params?.p_retention_days,
            auto_cleanup_enabled: params?.p_auto_cleanup_enabled,
            last_cleanup_at: null,
            last_cleanup_deleted_count: 0,
            last_cleanup_type: null,
            updated_at: '2026-12-12T10:00:00.000Z',
          },
          error: null,
        };
      }
      if (fnName === 'admin_preview_visitor_cleanup') {
        return { data: 5, error: null };
      }
      if (fnName === 'admin_execute_visitor_cleanup') {
        return {
          data: null,
          error: { message: 'Permission denied: Admin owner authorization required.' },
        };
      }
      return { data: null, error: { message: `Unexpected RPC ${fnName}` } };
    });

    vi.doMock('../lib/supabase', () => ({
      isSupabaseConfigured: true,
      isLocalDbModeAllowed: false,
      isMissingProductionConfig: false,
      supabase: {
        rpc: rpcMock,
      },
    }));

    const svc = await import('../services/portfolioService');

    const status = await svc.adminFetchVisitorRetentionStatus();
    expect(status.cron_scheduled).toBe(true);
    expect(status.cron_expression).toBe('15 2 * * *');
    expect(rpcMock).toHaveBeenCalledWith('admin_get_visitor_retention_status');

    const updated = await svc.adminUpdateVisitorRetention(60, false);
    expect(updated.retention_days).toBe(60);
    expect(updated.auto_cleanup_enabled).toBe(false);
    expect(rpcMock).toHaveBeenCalledWith('admin_update_visitor_retention', {
      p_retention_days: 60,
      p_auto_cleanup_enabled: false,
    });

    const preview = await svc.adminPreviewVisitorCleanup('custom_days', 15);
    expect(preview).toBe(5);
    expect(rpcMock).toHaveBeenCalledWith('admin_preview_visitor_cleanup', {
      p_mode: 'custom_days',
      p_days: 15,
      p_before_date: null,
    });

    await expect(
      svc.adminExecuteVisitorCleanup('custom_date', undefined, '2026-10-01T00:00:00.000Z')
    ).rejects.toThrow(/Permission denied/i);
    expect(rpcMock).toHaveBeenCalledWith('admin_execute_visitor_cleanup', {
      p_mode: 'custom_date',
      p_days: null,
      p_before_date: '2026-10-01T00:00:00.000Z',
    });

    vi.doUnmock('../lib/supabase');
    vi.resetModules();
  });

  it('completes Delete All Visitor Records UI flow with matching preview and deleted counts while preserving other tables', async () => {
    await localAuthApi.setupInitialPassword('Gowtham@123');
    seedTimedVisitorEvents();
    await submitContactMessage({
      sender_name: 'HR Contact',
      sender_email: 'hr@example.com',
      subject: 'Interview',
      message: 'Preserved contact message.',
    });
    const contactsBefore = localPortfolioApi.fetchTable('contact_submissions').length;
    const experiencesBefore = localPortfolioApi.fetchTable('experiences').length;

    render(
      <NotificationProvider>
        <AuthProvider>
          <ToastContainer />
          <VisitedListManager />
        </AuthProvider>
      </NotificationProvider>
    );

    expect(await screen.findByRole('button', { name: /Delete All Visitor Records/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delete All Visitor Records/i }));

    await waitFor(() => {
      expect(screen.getByText(/Confirm Visitor Analytics Deletion/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/4 visitor record\(s\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete 4 Record\(s\)/i }));

    expect(await screen.findByText(/Visitor Records Deleted/i)).toBeInTheDocument();
    const customDeleteCard = screen.getByLabelText(/Custom Delete Controls/i);
    expect(await within(customDeleteCard).findByRole('status')).toHaveTextContent(
      /Last Manual Deletion Result:.*Deleted 4 record\(s\)/i
    );
    expect((await adminFetchVisitorEvents()).length).toBe(0);
    expect(localPortfolioApi.fetchTable('contact_submissions').length).toBe(contactsBefore);
    expect(localPortfolioApi.fetchTable('experiences').length).toBe(experiencesBefore);
  });

  it('calls delete_all Supabase RPCs accurately and surfaces errors cleanly without faking success', async () => {
    vi.resetModules();
    let simulateWhereClauseError = false;

    const rpcMock = vi.fn(async (fnName: string) => {
      if (fnName === 'admin_preview_visitor_cleanup') {
        return { data: 60, error: null };
      }
      if (fnName === 'admin_execute_visitor_cleanup') {
        if (simulateWhereClauseError) {
          return { data: null, error: { message: 'DELETE requires a WHERE clause' } };
        }
        return {
          data: {
            deleted_count: 60,
            execution_type: 'delete_all',
            criteria_description: 'Deleted all visitor analytics records',
            executed_at: '2026-12-12T17:00:00.000Z',
          },
          error: null,
        };
      }
      return { data: null, error: { message: `Unexpected RPC ${fnName}` } };
    });

    vi.doMock('../lib/supabase', () => ({
      isSupabaseConfigured: true,
      isLocalDbModeAllowed: false,
      isMissingProductionConfig: false,
      supabase: { rpc: rpcMock },
    }));

    const svc = await import('../services/portfolioService');

    const preview = await svc.adminPreviewVisitorCleanup('delete_all');
    expect(preview).toBe(60);
    expect(rpcMock).toHaveBeenCalledWith('admin_preview_visitor_cleanup', {
      p_mode: 'delete_all',
      p_days: null,
      p_before_date: null,
    });

    const executed = await svc.adminExecuteVisitorCleanup('delete_all');
    expect(executed.deleted_count).toBe(60);
    expect(executed.execution_type).toBe('delete_all');
    expect(rpcMock).toHaveBeenCalledWith('admin_execute_visitor_cleanup', {
      p_mode: 'delete_all',
      p_days: null,
      p_before_date: null,
    });

    simulateWhereClauseError = true;
    await expect(svc.adminExecuteVisitorCleanup('delete_all')).rejects.toThrow(
      /DELETE requires a WHERE clause/i
    );

    vi.doUnmock('../lib/supabase');
    vi.resetModules();
  });

  it('shows inline dialog error and error toast without clearing records when Delete All execution fails', async () => {
    vi.resetModules();
    await localAuthApi.setupInitialPassword('Gowtham@123');
    seedTimedVisitorEvents();

    const actualService = await vi.importActual<typeof import('../services/portfolioService')>(
      '../services/portfolioService'
    );
    vi.doMock('../services/portfolioService', () => ({
      ...actualService,
      adminExecuteVisitorCleanup: vi.fn(async () => {
        throw new Error('DELETE requires a WHERE clause');
      }),
    }));

    const [{ VisitedListManager: MockedVisitedListManager }, { ToastContainer: MockedToasts }, { AuthProvider: MockedAuth }, { NotificationProvider: MockedNotif }] =
      await Promise.all([
        import('../components/admin/modules/VisitedListManager'),
        import('../components/common/ToastContainer'),
        import('../context/AuthContext'),
        import('../context/NotificationContext'),
      ]);

    render(
      <MockedNotif>
        <MockedAuth>
          <MockedToasts />
          <MockedVisitedListManager />
        </MockedAuth>
      </MockedNotif>
    );

    expect(await screen.findByRole('button', { name: /Delete All Visitor Records/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delete All Visitor Records/i }));

    await waitFor(() => {
      expect(screen.getByText(/Confirm Visitor Analytics Deletion/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete 4 Record\(s\)/i }));

    await waitFor(() => {
      const matches = screen.getAllByText(/DELETE requires a WHERE clause/i);
      expect(matches.length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText(/Visitor Records Deleted/i)).not.toBeInTheDocument();
    expect(localPortfolioApi.fetchTable('visitor_events').length).toBe(4);

    vi.doUnmock('../services/portfolioService');
    vi.resetModules();
  });

  it('verifies corrective SQL 008 fixes Delete All with an explicit predicate and preserves Admin security', () => {
    const sql = migration008Sql;

    // Must never execute DELETE without a WHERE clause inside or outside functions
    expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.visitor_events\s*;/i);

    // No top-level DELETE or TRUNCATE outside function bodies
    const outsideFunctions = sql
      .replace(/AS \$\$[\s\S]*?\$\$;/g, '')
      .replace(/^--.*$/gm, '');
    expect(outsideFunctions).not.toMatch(/\bDELETE\s+FROM\s+public\.visitor_events/i);
    expect(outsideFunctions).not.toMatch(/\bTRUNCATE\b/i);

    // Explicit primary-key predicate targeting ONLY public.visitor_events (no visited_at <= infinity exclusion)
    expect(sql).toMatch(/DELETE FROM public\.visitor_events\s+WHERE id IS NOT NULL;/);
    expect(sql).not.toContain('infinity');

    // Preserves Admin-only authorization & strict privileges
    expect(sql).toContain('IF NOT public.is_admin() THEN');
    expect(sql).toContain('SECURITY DEFINER');
    expect(sql).toContain('SET search_path = public');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.admin_execute_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon;'
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.admin_execute_visitor_cleanup(TEXT, INTEGER, TIMESTAMPTZ) TO authenticated;'
    );
  });

  it('verifies Migration 007 SQL is fail-closed, uses visited_at, and validates pg_cron without swallowing errors', () => {
    const sql = migration007Sql;

    // No top-level DELETE FROM visitor_events outside function bodies (no immediate cleanup during setup)
    const outsideFunctions = sql.replace(/AS \$\$[\s\S]*?\$\$;/g, '');
    expect(outsideFunctions).not.toMatch(/\bDELETE\s+FROM\s+public\.visitor_events/i);
    expect(outsideFunctions).not.toMatch(/\bTRUNCATE\b/i);

    // Strictly locks down admin/scheduler RPCs & tables
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.execute_visitor_retention_cleanup() FROM PUBLIC, anon, authenticated;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.execute_visitor_retention_cleanup() TO service_role, postgres;');
    expect(sql).toContain('IF NOT public.is_admin() THEN');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY;');

    // Fail-closed owner & configuration guards (no silent fallback deletion)
    expect(sql).toContain('IF v_owner_uid IS NULL THEN');
    expect(sql).toContain('IF NOT FOUND OR v_retention_days IS NULL THEN');
    expect(sql).toContain('WHERE visited_at < v_cutoff');

    // Non-silent pg_cron verification (daily at 02:15 UTC)
    expect(sql).toContain("'15 2 * * *'");
    expect(sql).toContain('PERFORM cron.unschedule(v_existing_job_id);');
    expect(sql).toContain('pg_cron job registration verification failed');
    expect(sql).not.toMatch(/DO \$\$[\s\S]*EXCEPTION WHEN OTHERS THEN\s+NULL;/i);
  });
});
