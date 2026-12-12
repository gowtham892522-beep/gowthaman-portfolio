import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  History,
  Lock,
  Monitor,
  RefreshCw,
  Save,
  Shield,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { supabase } from '../../../lib/supabase';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminExecuteVisitorCleanup,
  adminFetchVisitorEvents,
  adminFetchVisitorRetentionStatus,
  adminPreviewVisitorCleanup,
  adminUpdateVisitorRetention,
} from '../../../services/portfolioService';
import type {
  VisitorCleanupExecutionResult,
  VisitorCleanupMode,
  VisitorEvent,
  VisitorRetentionStatusSummary,
} from '../../../types/portfolio';
import { ConfirmDialog } from '../../common/ConfirmDialog';

type DateRangeFilter = 'today' | '7d' | '30d' | 'custom' | 'all';
type RetentionPreset = '7' | '15' | '30' | '60' | '90' | 'custom';

interface PendingCleanupDialog {
  mode: VisitorCleanupMode;
  days?: number;
  beforeDateIso?: string;
  criteriaText: string;
  previewCount: number;
}

const RETENTION_PRESETS: { value: RetentionPreset; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '15', label: '15 days' },
  { value: '30', label: '30 days (Default)' },
  { value: '60', label: '60 days' },
  { value: '90', label: '90 days' },
  { value: 'custom', label: 'Custom number of days' },
];

export function VisitedListManager() {
  const { isAdmin } = useAuth();
  const { notify } = useNotifications();
  const [events, setEvents] = useState<VisitorEvent[]>([]);
  const [retentionStatus, setRetentionStatus] = useState<VisitorRetentionStatusSummary | null>(null);
  const [retentionError, setRetentionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');

  // Retention Settings state
  const [retentionPreset, setRetentionPreset] = useState<RetentionPreset>('30');
  const [customRetentionDays, setCustomRetentionDays] = useState<number>(30);
  const [autoCleanupEnabled, setAutoCleanupEnabled] = useState<boolean>(true);
  const [savingRetention, setSavingRetention] = useState(false);

  // Custom Delete state
  const [deleteOlderDays, setDeleteOlderDays] = useState<number>(30);
  const [deleteBeforeDate, setDeleteBeforeDate] = useState<string>('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingDialog, setPendingDialog] = useState<PendingCleanupDialog | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [lastDeletionResult, setLastDeletionResult] = useState<VisitorCleanupExecutionResult | null>(
    null
  );

  const load = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      setRetentionStatus(null);
      setEvents([]);
      return;
    }

    setLoading(true);
    setRetentionError(null);
    try {
      const [eventsOutcome, retentionOutcome] = await Promise.allSettled([
        adminFetchVisitorEvents(),
        adminFetchVisitorRetentionStatus(),
      ]);

      if (eventsOutcome.status === 'fulfilled') {
        setEvents(eventsOutcome.value);
      } else {
        await notify({ type: 'error', message: mapSupabaseError(eventsOutcome.reason) });
      }

      if (retentionOutcome.status === 'fulfilled') {
        const retStatus = retentionOutcome.value;
        setRetentionStatus(retStatus);
        const days = retStatus.settings.retention_days ?? 30;
        const presetMatch = (['7', '15', '30', '60', '90'] as const).find(
          (p) => Number(p) === days
        );
        setRetentionPreset(presetMatch ?? 'custom');
        setCustomRetentionDays(days);
        setAutoCleanupEnabled(retStatus.settings.auto_cleanup_enabled);
      } else {
        const errMsg = mapSupabaseError(retentionOutcome.reason);
        setRetentionStatus(null);
        setRetentionError(errMsg);
        await notify({ type: 'error', message: errMsg });
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify]);

  useEffect(() => {
    void load();
    if (!isAdmin) return undefined;

    const channel = supabase
      .channel('admin-visitor-events-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'visitor_events' },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, load]);

  const summary = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const start7d = now.getTime() - 7 * 86_400_000;
    const start30d = now.getTime() - 30 * 86_400_000;

    const uniqueVisitors = new Set(events.map((e) => e.anonymous_visitor_id)).size;
    let todayCount = 0;
    let last7dCount = 0;
    let last30dCount = 0;
    const sectionCounts = new Map<string, number>();
    const deviceCounts = new Map<string, number>();
    const browserCounts = new Map<string, number>();

    events.forEach((ev) => {
      const t = new Date(ev.visited_at).getTime();
      if (t >= startToday) todayCount += 1;
      if (t >= start7d) last7dCount += 1;
      if (t >= start30d) last30dCount += 1;

      sectionCounts.set(ev.section_name, (sectionCounts.get(ev.section_name) ?? 0) + 1);
      deviceCounts.set(ev.device_category, (deviceCounts.get(ev.device_category) ?? 0) + 1);
      browserCounts.set(ev.browser_category, (browserCounts.get(ev.browser_category) ?? 0) + 1);
    });

    const sortEntries = (map: Map<string, number>) =>
      Array.from(map.entries()).sort((a, b) => b[1] - a[1]);

    return {
      totalVisits: events.length,
      uniqueVisitors,
      todayCount,
      last7dCount,
      last30dCount,
      topSections: sortEntries(sectionCounts),
      devices: sortEntries(deviceCounts),
      browsers: sortEntries(browserCounts),
    };
  }, [events]);

  const availableSections = useMemo(
    () => Array.from(new Set(events.map((e) => e.section_name))).sort(),
    [events]
  );

  const filteredEvents = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const start7d = now.getTime() - 7 * 86_400_000;
    const start30d = now.getTime() - 30 * 86_400_000;

    return events.filter((ev) => {
      const t = new Date(ev.visited_at).getTime();
      if (dateFilter === 'today' && t < startToday) return false;
      if (dateFilter === '7d' && t < start7d) return false;
      if (dateFilter === '30d' && t < start30d) return false;
      if (dateFilter === 'custom') {
        if (customStart) {
          const s = new Date(customStart).getTime();
          if (t < s) return false;
        }
        if (customEnd) {
          const e = new Date(customEnd).getTime() + 86_399_999;
          if (t > e) return false;
        }
      }
      if (sectionFilter !== 'all' && ev.section_name !== sectionFilter) return false;
      return true;
    });
  }, [events, dateFilter, customStart, customEnd, sectionFilter]);

  const effectiveRetentionDays =
    retentionPreset === 'custom' ? customRetentionDays : Number(retentionPreset);

  const handleSaveRetention = async () => {
    if (!isAdmin || savingRetention) return;
    if (!Number.isInteger(effectiveRetentionDays) || effectiveRetentionDays < 1 || effectiveRetentionDays > 3650) {
      await notify({
        type: 'warning',
        message: 'Please enter a valid custom retention period between 1 and 3650 days.',
      });
      return;
    }

    setSavingRetention(true);
    try {
      await adminUpdateVisitorRetention(effectiveRetentionDays, autoCleanupEnabled);
      await notify({
        type: 'success',
        title: 'Retention Updated',
        message: `Visitor data retention saved (${effectiveRetentionDays} days, auto cleanup ${autoCleanupEnabled ? 'enabled' : 'paused'}).`,
      });
      await load();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSavingRetention(false);
    }
  };

  const openCleanupPreview = async (mode: VisitorCleanupMode) => {
    if (!isAdmin || previewBusy || deleting) return;

    let daysArg: number | undefined;
    let dateIsoArg: string | undefined;
    let criteriaText = '';

    if (mode === 'custom_days') {
      if (!Number.isInteger(deleteOlderDays) || deleteOlderDays < 1 || deleteOlderDays > 3650) {
        await notify({
          type: 'warning',
          message: 'Please enter a valid number of days (1 to 3650).',
        });
        return;
      }
      daysArg = deleteOlderDays;
      criteriaText = `Visitor analytics records older than ${deleteOlderDays} day(s)`;
    } else if (mode === 'custom_date') {
      if (!deleteBeforeDate) {
        await notify({
          type: 'warning',
          message: 'Please select a cutoff date before previewing deletion.',
        });
        return;
      }
      const cutoffDate = new Date(`${deleteBeforeDate}T00:00:00`);
      if (Number.isNaN(cutoffDate.getTime())) {
        await notify({ type: 'error', message: 'Invalid cutoff date.' });
        return;
      }
      dateIsoArg = cutoffDate.toISOString();
      criteriaText = `Visitor analytics records recorded before ${deleteBeforeDate}`;
    } else {
      criteriaText = 'ALL visitor analytics records in visitor_events';
    }

    setPreviewBusy(true);
    setDialogError(null);
    try {
      const previewCount = await adminPreviewVisitorCleanup(mode, daysArg, dateIsoArg);
      setPendingDialog({
        mode,
        days: daysArg,
        beforeDateIso: dateIsoArg,
        criteriaText,
        previewCount,
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleConfirmCleanup = async () => {
    if (!pendingDialog || !isAdmin || deleting) return;
    setDeleting(true);
    setDialogError(null);
    try {
      const res = await adminExecuteVisitorCleanup(
        pendingDialog.mode,
        pendingDialog.days,
        pendingDialog.beforeDateIso
      );
      setPendingDialog(null);
      setLastDeletionResult(res);
      await notify({
        type: 'success',
        title: 'Visitor Records Deleted',
        message: `Removed ${res.deleted_count} visitor record(s). ${res.criteria_description}`,
      });
      await load();
    } catch (err) {
      const errMsg = mapSupabaseError(err);
      setDialogError(errMsg);
      await notify({ type: 'error', message: errMsg });
    } finally {
      setDeleting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="admin-module">
        <div className="module-header">
          <div>
            <h2>Visited List &amp; Privacy-Conscious Analytics</h2>
            <p className="muted">
              Admin Owner authentication is required to manage visitor analytics and retention settings.
            </p>
          </div>
        </div>
        <div className="inline-banner banner-error" role="alert">
          <Lock size={17} />
          <span>
            <strong>Permission Denied:</strong> Only the authorized portfolio Admin Owner can access
            visitor analytics, retention configuration, cleanup history, or manual deletion controls.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Visited List & Privacy-Conscious Analytics</h2>
          <p className="muted">
            Anonymous portfolio traffic, section engagement, device categories, and referral sources.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={14} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="inline-banner banner-info">
        <Shield size={17} />
        <span>
          <strong>Privacy Notice:</strong> Anonymous browsing records only session IDs, visited sections,
          device/browser categories, and referrers. Real visitor names and emails are never collected or
          inferred unless a visitor voluntarily submits the Contact Form (see Contact Enquiries).
        </span>
      </div>

      <div className="stats-grid">
        <div className="card stat-card">
          <div className="stat-icon tone-royal">
            <Eye size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.totalVisits}</span>
            <span className="stat-label">Total Portfolio Visits</span>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon tone-teal">
            <Users size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.uniqueVisitors}</span>
            <span className="stat-label">Unique Visitors (Est.)</span>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon tone-violet">
            <Calendar size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.todayCount}</span>
            <span className="stat-label">Today&apos;s Visits</span>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon tone-amber">
            <Globe size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">
              {summary.last7dCount} / {summary.last30dCount}
            </span>
            <span className="stat-label">Last 7d / 30d Visits</span>
          </div>
        </div>
      </div>

      <div className="cards-grid-3" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h3>Most Visited Sections</h3>
          {summary.topSections.length === 0 ? (
            <p className="muted-sm">No section visits recorded yet.</p>
          ) : (
            <ul className="analytics-breakdown-list">
              {summary.topSections.slice(0, 6).map(([sec, count]) => (
                <li key={sec}>
                  <span>{sec}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-title-icon">
            <Smartphone size={17} />
            <h3>Device Categories</h3>
          </div>
          {summary.devices.length === 0 ? (
            <p className="muted-sm">No device data yet.</p>
          ) : (
            <ul className="analytics-breakdown-list">
              {summary.devices.map(([dev, count]) => (
                <li key={dev}>
                  <span>{dev}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-title-icon">
            <Monitor size={17} />
            <h3>Browser Categories</h3>
          </div>
          {summary.browsers.length === 0 ? (
            <p className="muted-sm">No browser data yet.</p>
          ) : (
            <ul className="analytics-breakdown-list">
              {summary.browsers.map(([br, count]) => (
                <li key={br}>
                  <span>{br}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="cards-grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card form-card" aria-label="Visitor Data Retention Settings">
          <div className="card-title-icon">
            <Clock size={18} className="text-royal" />
            <h3>Visitor Data Retention</h3>
          </div>

          {retentionError && (
            <div className="inline-banner banner-error" role="alert">
              <AlertTriangle size={16} />
              <span>Failed to load retention configuration from Supabase: {retentionError}</span>
            </div>
          )}

          <div className="detail-kv-list">
            <div>
              <span className="muted-sm">Current Retention Days</span>
              <strong>
                {retentionStatus
                  ? `${retentionStatus.settings.retention_days} days`
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Automatic Cleanup</span>
              <strong>
                {retentionStatus
                  ? retentionStatus.settings.auto_cleanup_enabled
                    ? 'ON'
                    : 'OFF'
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Cron Job Status</span>
              <strong>
                {retentionStatus
                  ? `${retentionStatus.cron_scheduled ? 'Active' : 'Inactive'} (visitor-events-daily-retention · ${
                      retentionStatus.cron_expression
                    } UTC)`
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Next Scheduled Cleanup</span>
              <strong>
                {retentionStatus
                  ? retentionStatus.settings.auto_cleanup_enabled && retentionStatus.next_scheduled_run_at
                    ? new Date(retentionStatus.next_scheduled_run_at).toLocaleString()
                    : 'Paused / Off'
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Last Cleanup Date</span>
              <strong>
                {retentionStatus
                  ? retentionStatus.settings.last_cleanup_at
                    ? new Date(retentionStatus.settings.last_cleanup_at).toLocaleString()
                    : 'Not executed yet'
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Last Deleted Record Count</span>
              <strong>
                {retentionStatus
                  ? retentionStatus.settings.last_cleanup_at
                    ? `${retentionStatus.settings.last_cleanup_deleted_count} record(s)${
                        retentionStatus.settings.last_cleanup_type
                          ? ` (${retentionStatus.settings.last_cleanup_type})`
                          : ''
                      }`
                    : '0 record(s)'
                  : loading
                  ? 'Loading...'
                  : 'Unavailable'}
              </strong>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="visitor-retention-preset">Retention Preset</label>
              <select
                id="visitor-retention-preset"
                value={retentionPreset}
                onChange={(e) => {
                  const val = e.target.value as RetentionPreset;
                  setRetentionPreset(val);
                  if (val !== 'custom') {
                    setCustomRetentionDays(Number(val));
                  }
                }}
              >
                {RETENTION_PRESETS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {retentionPreset === 'custom' && (
              <div className="form-field">
                <label htmlFor="visitor-retention-custom-days">Custom Days (1–3650)</label>
                <input
                  id="visitor-retention-custom-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={customRetentionDays}
                  onChange={(e) => setCustomRetentionDays(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={autoCleanupEnabled}
              onChange={(e) => setAutoCleanupEnabled(e.target.checked)}
            />
            <span>Automatically delete visitor_events older than retention period daily</span>
          </label>

          <div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={savingRetention || !isAdmin || Boolean(retentionError)}
              onClick={() => void handleSaveRetention()}
            >
              <Save size={14} />
              <span>{savingRetention ? 'Saving...' : 'Save Retention Setting'}</span>
            </button>
          </div>
        </div>

        <div className="card form-card" aria-label="Custom Delete Controls">
          <div className="card-title-icon">
            <Trash2 size={18} className="text-danger" />
            <h3>Custom Delete (visitor_events only)</h3>
          </div>
          <p className="muted-sm">
            Delete anonymous visitor records manually. Portfolio content, contact enquiries, and notifications are never affected.
          </p>

          {lastDeletionResult && (
            <div className="inline-banner banner-success" role="status">
              <CheckCircle2 size={16} />
              <span>
                <strong>Last Manual Deletion Result:</strong> Deleted {lastDeletionResult.deleted_count}{' '}
                record(s) — {lastDeletionResult.criteria_description} (
                {new Date(lastDeletionResult.executed_at).toLocaleString()}).
              </span>
            </div>
          )}

          <div className="form-row-2" style={{ alignItems: 'end' }}>
            <div className="form-field">
              <label htmlFor="custom-delete-days">Older Than (Days)</label>
              <input
                id="custom-delete-days"
                type="number"
                min={1}
                max={3650}
                value={deleteOlderDays}
                onChange={(e) => setDeleteOlderDays(Number(e.target.value))}
              />
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={previewBusy || deleting || !isAdmin}
                onClick={() => void openCleanupPreview('custom_days')}
              >
                <Trash2 size={14} />
                <span>{previewBusy ? 'Counting...' : 'Delete Older Than Days'}</span>
              </button>
            </div>
          </div>

          <div className="form-row-2" style={{ alignItems: 'end' }}>
            <div className="form-field">
              <label htmlFor="custom-delete-date">Before Selected Date</label>
              <input
                id="custom-delete-date"
                type="date"
                value={deleteBeforeDate}
                onChange={(e) => setDeleteBeforeDate(e.target.value)}
              />
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={previewBusy || deleting || !isAdmin}
                onClick={() => void openCleanupPreview('custom_date')}
              >
                <Trash2 size={14} />
                <span>{previewBusy ? 'Counting...' : 'Delete Before Date'}</span>
              </button>
            </div>
          </div>

          <div style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border-color, #e2e8f0)' }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={previewBusy || deleting || !isAdmin}
              onClick={() => void openCleanupPreview('delete_all')}
            >
              <Trash2 size={14} />
              <span>{previewBusy ? 'Counting...' : 'Delete All Visitor Records'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="card table-card" style={{ marginBottom: '1.25rem' }} aria-label="Recent Cleanup History">
        <div className="card-title-icon">
          <History size={17} />
          <h3>Recent Cleanup History ({retentionStatus?.logs.length ?? 0})</h3>
        </div>
        {retentionError ? (
          <p className="muted-sm">Unable to load cleanup execution logs.</p>
        ) : !retentionStatus ? (
          <p className="muted-sm">Loading cleanup execution history...</p>
        ) : retentionStatus.logs.length === 0 ? (
          <p className="muted-sm">No cleanup executions recorded yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Executed At</th>
                  <th>Type</th>
                  <th>Deleted Records</th>
                  <th>Criteria</th>
                </tr>
              </thead>
              <tbody>
                {retentionStatus.logs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.executed_at).toLocaleString()}</td>
                    <td>
                      <code>{log.execution_type}</code>
                    </td>
                    <td>
                      <strong>{log.deleted_count}</strong>
                    </td>
                    <td>{log.criteria_description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="toolbar-row card">
        <div className="filter-pills">
          {(
            [
              { key: 'today', label: 'Today' },
              { key: '7d', label: 'Last 7 Days' },
              { key: '30d', label: 'Last 30 Days' },
              { key: 'all', label: 'All Time' },
              { key: 'custom', label: 'Custom Range' },
            ] as { key: DateRangeFilter; label: string }[]
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`filter-pill ${dateFilter === opt.key ? 'is-active' : ''}`}
              onClick={() => setDateFilter(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          style={{ width: 'auto', minWidth: '180px' }}
          aria-label="Filter by section"
        >
          <option value="all">All Sections</option>
          {availableSections.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>
      </div>

      {dateFilter === 'custom' && (
        <div className="card form-row-2" style={{ marginBottom: '1rem' }}>
          <div className="form-field">
            <label htmlFor="visit-start">From Date</label>
            <input
              id="visit-start"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="visit-end">To Date</label>
            <input
              id="visit-end"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="card table-card">
        <h3>Recent Visits ({filteredEvents.length})</h3>
        {loading ? (
          <p className="muted-sm">Loading visitor activity...</p>
        ) : filteredEvents.length === 0 ? (
          <p className="muted-sm">No visitor events matching your filters.</p>
        ) : (
          <div className="table-scroll">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Visit Date &amp; Time</th>
                  <th>Anonymous Visitor ID</th>
                  <th>Page / Section</th>
                  <th>Device</th>
                  <th>Browser</th>
                  <th>Referral Source</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td>{new Date(ev.visited_at).toLocaleString()}</td>
                    <td>
                      <code>{ev.anonymous_visitor_id.slice(0, 18)}</code>
                    </td>
                    <td>
                      {ev.page_path} — <strong>{ev.section_name}</strong>
                    </td>
                    <td>{ev.device_category}</td>
                    <td>{ev.browser_category}</td>
                    <td>{ev.referral_source || 'Direct'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDialog)}
        title="Confirm Visitor Analytics Deletion"
        description={
          pendingDialog
            ? `This will permanently delete ${pendingDialog.previewCount} record(s) from visitor_events matching: ${pendingDialog.criteriaText}. Contact enquiries, notifications, and portfolio records will NOT be affected.`
            : ''
        }
        confirmLabel={
          pendingDialog && pendingDialog.previewCount > 0
            ? `Delete ${pendingDialog.previewCount} Record(s)`
            : 'Nothing to Delete'
        }
        variant="danger"
        busy={deleting}
        confirmDisabled={(pendingDialog?.previewCount ?? 0) === 0}
        onConfirm={() => void handleConfirmCleanup()}
        onCancel={() => {
          if (!deleting) {
            setPendingDialog(null);
            setDialogError(null);
          }
        }}
      >
        {pendingDialog && (
          <div className="inline-banner banner-warning" style={{ marginTop: '0.5rem' }}>
            <span>
              <strong>Preview Count:</strong> {pendingDialog.previewCount} visitor record(s) |{' '}
              <strong>Criteria:</strong> {pendingDialog.criteriaText}
            </span>
          </div>
        )}
        {dialogError && (
          <div className="inline-banner banner-error" role="alert" style={{ marginTop: '0.5rem' }}>
            <AlertTriangle size={16} />
            <span>{dialogError}</span>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
