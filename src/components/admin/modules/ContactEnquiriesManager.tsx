import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Mail,
  MailOpen,
  RefreshCw,
  Reply,
  Search,
  Trash2,
} from 'lucide-react';
import { useNotifications } from '../../../context/NotificationContext';
import { supabase } from '../../../lib/supabase';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminDeleteMessage,
  adminFetchMessages,
  adminUpdateContactSubmission,
} from '../../../services/portfolioService';
import type { ContactSubmission } from '../../../types/portfolio';
import { ConfirmDialog } from '../../common/ConfirmDialog';

interface ContactEnquiriesManagerProps {
  initialSubmissionId?: string | null;
}

export function ContactEnquiriesManager({
  initialSubmissionId,
}: ContactEnquiriesManagerProps) {
  const { notify } = useNotifications();
  const [items, setItems] = useState<ContactSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSubmissionId ?? null);
  const [notesDraft, setNotesDraft] = useState('');
  const [replyStatusDraft, setReplyStatusDraft] =
    useState<ContactSubmission['reply_status']>('pending');
  const [savingNotes, setSavingNotes] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactSubmission | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchMessages();
      setItems(rows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();

    const channel = supabase
      .channel('admin-contact-submissions-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contact_submissions' },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => {
    if (initialSubmissionId) {
      setSelectedId(initialSubmissionId);
    }
  }, [initialSubmissionId]);

  const selected = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setNotesDraft(selected.admin_notes || '');
      setReplyStatusDraft(selected.reply_status || 'pending');
    }
  }, [selected]);

  const openMessage = async (msg: ContactSubmission) => {
    setSelectedId(msg.id);
    if (msg.read_status === 'unread') {
      await adminUpdateContactSubmission(msg.id, { read_status: 'read' });
      setItems((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, read_status: 'read' } : m))
      );
    }
  };

  const toggleReadStatus = async (msg: ContactSubmission) => {
    const next = msg.read_status === 'unread' ? 'read' : 'unread';
    await adminUpdateContactSubmission(msg.id, { read_status: next });
    setItems((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, read_status: next } : m))
    );
    await notify({
      type: 'success',
      message: `Marked message as ${next}.`,
      durationMs: 2500,
    });
  };

  const saveFollowUp = async () => {
    if (!selected) return;
    setSavingNotes(true);
    try {
      await adminUpdateContactSubmission(selected.id, {
        reply_status: replyStatusDraft,
        admin_notes: notesDraft.trim(),
      });
      setItems((prev) =>
        prev.map((m) =>
          m.id === selected.id
            ? { ...m, reply_status: replyStatusDraft, admin_notes: notesDraft.trim() }
            : m
        )
      );
      await notify({
        type: 'success',
        message: 'Enquiry follow-up notes updated.',
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSavingNotes(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminDeleteMessage(deleteTarget.id);
      if (selectedId === deleteTarget.id) setSelectedId(null);
      setDeleteTarget(null);
      await notify({ type: 'success', message: 'Contact enquiry deleted.' });
      await load();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((m) => {
      if (
        q &&
        !m.sender_name.toLowerCase().includes(q) &&
        !m.sender_email.toLowerCase().includes(q) &&
        !m.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && m.read_status !== statusFilter) return false;
      if (dateFilter && !m.submitted_at.startsWith(dateFilter)) return false;
      return true;
    });
  }, [items, search, statusFilter, dateFilter]);

  const unreadCount = items.filter((m) => m.read_status === 'unread').length;

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Contact Visitors / Enquiries</h2>
          <p className="muted">
            Voluntary Contact Form submissions ({items.length} total, {unreadCount} unread).
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="toolbar-row card">
        <div className="search-box">
          <Search size={15} />
          <input
            type="search"
            placeholder="Search by sender name, email, or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          style={{ width: 'auto' }}
          aria-label="Filter by submission date"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unread' | 'read')}
          style={{ width: 'auto' }}
        >
          <option value="all">All ({items.length})</option>
          <option value="unread">Unread ({unreadCount})</option>
          <option value="read">Read ({items.length - unreadCount})</option>
        </select>
      </div>

      <div className="enquiries-split-grid">
        <div className="admin-list">
          {loading ? (
            <div className="card">Loading contact enquiries...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No contact enquiries matching your filter.</div>
          ) : (
            filtered.map((msg) => (
              <div
                key={msg.id}
                className={`card admin-item-card enquiry-list-card ${
                  msg.read_status === 'unread' ? 'is-unread' : ''
                } ${selectedId === msg.id ? 'is-selected' : ''}`}
                onClick={() => void openMessage(msg)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void openMessage(msg);
                }}
              >
                <div className="admin-item-main">
                  <div className="admin-item-badges">
                    <span
                      className={`status-pill ${
                        msg.read_status === 'unread' ? 'is-published' : 'is-draft'
                      }`}
                    >
                      {msg.read_status === 'unread' ? 'Unread' : 'Read'}
                    </span>
                    <span className="soft-badge">{msg.reply_status}</span>
                    <span className="muted-sm">
                      {new Date(msg.submitted_at).toLocaleString()}
                    </span>
                  </div>
                  <h3>{msg.subject}</h3>
                  <p className="muted-sm">
                    <strong>{msg.sender_name}</strong> ({msg.sender_email})
                  </p>
                  <p className="muted-sm" style={{ marginTop: '0.25rem' }}>
                    {msg.message.slice(0, 110)}
                    {msg.message.length > 110 ? '…' : ''}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card enquiry-detail-pane">
          {!selected ? (
            <div className="empty-card">
              <Mail size={28} style={{ marginBottom: '0.5rem' }} />
              <p>Select an enquiry to view the complete message and reply options.</p>
            </div>
          ) : (
            <div>
              <div className="card-header-row" style={{ marginBottom: '0.75rem' }}>
                <div>
                  <span
                    className={`status-pill ${
                      selected.read_status === 'unread' ? 'is-published' : 'is-draft'
                    }`}
                  >
                    {selected.read_status === 'unread' ? 'Unread' : 'Read'}
                  </span>
                  <h3 style={{ marginTop: '0.4rem' }}>{selected.subject}</h3>
                </div>
                <div className="admin-item-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void toggleReadStatus(selected)}
                  >
                    {selected.read_status === 'unread' ? (
                      <>
                        <Check size={14} /> Mark Read
                      </>
                    ) : (
                      <>
                        <MailOpen size={14} /> Mark Unread
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn text-danger"
                    onClick={() => setDeleteTarget(selected)}
                    title="Delete message"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="enquiry-meta-box">
                <div>
                  <span className="muted-sm">Sender</span>
                  <strong>{selected.sender_name}</strong>
                </div>
                <div>
                  <span className="muted-sm">Email</span>
                  <a href={`mailto:${selected.sender_email}`}>{selected.sender_email}</a>
                </div>
                <div>
                  <span className="muted-sm">Received</span>
                  <span>{new Date(selected.submitted_at).toLocaleString()}</span>
                </div>
              </div>

              <div className="enquiry-message-body">{selected.message}</div>

              <div className="form-actions-bar" style={{ marginBottom: '1rem' }}>
                <a
                  href={`mailto:${selected.sender_email}?subject=${encodeURIComponent(
                    `Re: ${selected.subject}`
                  )}`}
                  className="btn btn-primary btn-sm"
                >
                  <Reply size={14} />
                  <span>Reply via Email ({selected.sender_email})</span>
                </a>
              </div>

              <div className="form-card">
                <div className="form-field">
                  <label htmlFor="reply-status">Reply Status</label>
                  <select
                    id="reply-status"
                    value={replyStatusDraft}
                    onChange={(e) =>
                      setReplyStatusDraft(e.target.value as ContactSubmission['reply_status'])
                    }
                  >
                    <option value="pending">Pending</option>
                    <option value="replied">Replied</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="admin-notes">Optional Reply / Admin Notes</label>
                  <textarea
                    id="admin-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Record follow-up notes or interview dates..."
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={savingNotes}
                  onClick={() => void saveFollowUp()}
                >
                  {savingNotes ? 'Saving...' : 'Save Notes & Status'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Contact Enquiry"
        description={`Delete enquiry "${deleteTarget?.subject}" from ${deleteTarget?.sender_name}?`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
