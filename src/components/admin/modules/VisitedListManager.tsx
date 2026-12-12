import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Eye, Globe, Monitor, RefreshCw, Shield, Smartphone, Users } from 'lucide-react';
import { useNotifications } from '../../../context/NotificationContext';
import { supabase } from '../../../lib/supabase';
import { mapSupabaseError } from '../../../lib/validation';
import { adminFetchVisitorEvents } from '../../../services/portfolioService';
import type { VisitorEvent } from '../../../types/portfolio';

type DateRangeFilter = 'today' | '7d' | '30d' | 'custom' | 'all';

export function VisitedListManager() {
  const { notify } = useNotifications();
  const [events, setEvents] = useState<VisitorEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchVisitorEvents();
      setEvents(rows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();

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
  }, [load]);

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
    </div>
  );
}
