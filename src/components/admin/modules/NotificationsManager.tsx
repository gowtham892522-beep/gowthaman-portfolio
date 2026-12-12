import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, ExternalLink, MailOpen, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import type { NotificationRecord, NotificationType } from '../../../types/portfolio';

interface NotificationsManagerProps {
  onOpenContactSubmission?: (submissionId?: string | null) => void;
}

export function NotificationsManager({ onOpenContactSubmission }: NotificationsManagerProps) {
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    loadingHistory,
    refreshNotifications,
    markAsRead,
    markAsUnread,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [filterType, setFilterType] = useState<'all' | NotificationType>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unread' | 'read'>('all');

  useEffect(() => {
    if (user?.id) {
      void refreshNotifications(user.id);
    }
  }, [user?.id, refreshNotifications]);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      const typeMatch = filterType === 'all' || n.notification_type === filterType;
      const statusMatch =
        filterStatus === 'all' ||
        (filterStatus === 'unread' && !n.is_read) ||
        (filterStatus === 'read' && n.is_read);
      return typeMatch && statusMatch;
    });
  }, [notifications, filterType, filterStatus]);

  const handleOpenNotification = async (n: NotificationRecord) => {
    if (!n.is_read) {
      await markAsRead(n.id);
    }
    if ((n.category === 'contact' || n.related_submission_id) && onOpenContactSubmission) {
      onOpenContactSubmission(n.related_submission_id);
    }
  };

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Notification History</h2>
          <p className="muted">
            Live audit trail of Supabase CMS, security renewal, and contact enquiries ({unreadCount} unread).
          </p>
        </div>
        <div className="admin-item-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => user?.id && void refreshNotifications(user.id)}
            disabled={loadingHistory}
          >
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => user?.id && void markAllAsRead(user.id)}
            disabled={unreadCount === 0}
          >
            <CheckCheck size={14} />
            <span>Mark All as Read</span>
          </button>
        </div>
      </div>

      <div className="toolbar-row card">
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as 'all' | NotificationType)}
        >
          <option value="all">All Types</option>
          <option value="success">Success</option>
          <option value="error">Error</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | 'unread' | 'read')}
        >
          <option value="all">All Statuses</option>
          <option value="unread">Unread Only</option>
          <option value="read">Read Only</option>
        </select>
      </div>

      {loadingHistory ? (
        <div className="card">Loading notification history...</div>
      ) : filtered.length === 0 ? (
        <div className="card empty-card">
          <Bell size={24} style={{ marginBottom: '0.5rem' }} />
          <p>No notifications matching your filter.</p>
        </div>
      ) : (
        <div className="admin-list">
          {filtered.map((n) => {
            const isContact = n.category === 'contact' || Boolean(n.related_submission_id);
            return (
              <div
                key={n.id}
                className={`card admin-item-card notif-history-card ${!n.is_read ? 'is-unread' : ''}`}
              >
                <div
                  className="admin-item-main"
                  style={isContact ? { cursor: 'pointer' } : undefined}
                  onClick={isContact ? () => void handleOpenNotification(n) : undefined}
                >
                  <div className="admin-item-badges">
                    <span className={`notif-type-badge type-${n.notification_type}`}>
                      {n.notification_type.toUpperCase()}
                    </span>
                    <span className="soft-badge">{n.category}</span>
                    <span className={`status-pill ${n.is_read ? 'is-draft' : 'is-published'}`}>
                      {n.is_read ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <h3>{n.title}</h3>
                  <p>{n.message}</p>
                  <time className="muted-sm">
                    {new Date(n.created_at).toLocaleString()}
                  </time>
                </div>
                <div className="admin-item-actions">
                  {isContact && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void handleOpenNotification(n)}
                      title="Open Contact Message"
                    >
                      <ExternalLink size={14} />
                      <span>Open Message</span>
                    </button>
                  )}
                  {!n.is_read ? (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void markAsRead(n.id)}
                      title="Mark as read"
                    >
                      <Check size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void markAsUnread(n.id)}
                      title="Mark as unread"
                    >
                      <MailOpen size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn text-danger"
                    onClick={() => void deleteNotification(n.id)}
                    title="Delete notification"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
