import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  Bell,
  Briefcase,
  Compass,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import type { AdminModuleKey, NotificationRecord } from '../../types/portfolio';

interface AdminLayoutProps {
  activeModule: AdminModuleKey;
  onSelectModule: (module: AdminModuleKey) => void;
  onOpenContactSubmission?: (submissionId?: string | null) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: AdminModuleKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'profile', label: 'Profile Management', icon: User },
  { key: 'about', label: 'About Management', icon: FileText },
  { key: 'snapshots', label: 'Professional Snapshot', icon: Sparkles },
  { key: 'experience', label: 'Experience Management', icon: Briefcase },
  { key: 'skills', label: 'Skills Management', icon: Sparkles },
  { key: 'education', label: 'Education Management', icon: GraduationCap },
  { key: 'projects', label: 'Projects Management', icon: FolderKanban },
  { key: 'certificates', label: 'Certificates Management', icon: Award },
  { key: 'languages', label: 'Languages Management', icon: Globe2 },
  { key: 'resume', label: 'Resume Builder', icon: FileText },
  { key: 'categories', label: 'Category Management', icon: Layers },
  { key: 'career', label: 'Career Profile', icon: Compass },
  { key: 'visited', label: 'Visited List', icon: Activity },
  { key: 'enquiries', label: 'Contact Enquiries', icon: Mail },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'trash', label: 'Trash & Recovery', icon: Trash2 },
  { key: 'settings', label: 'Contact & Site Settings', icon: Settings },
  { key: 'account', label: 'Account Settings', icon: Shield },
];

export function AdminLayout({
  activeModule,
  onSelectModule,
  onOpenContactSubmission,
  children,
}: AdminLayoutProps) {
  const { user, signOut } = useAuth();
  const { notifications, unreadCount, markAsRead, refreshNotifications } = useNotifications();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    if (user?.id) {
      void refreshNotifications(user.id);
    }
  }, [user?.id, refreshNotifications]);

  const handleBellItemClick = async (n: NotificationRecord) => {
    if (!n.is_read) {
      await markAsRead(n.id);
    }
    setBellOpen(false);
    if ((n.category === 'contact' || n.related_submission_id) && onOpenContactSubmission) {
      onOpenContactSubmission(n.related_submission_id);
    } else {
      onSelectModule('notifications');
    }
  };

  const activeTitle =
    NAV_ITEMS.find((item) => item.key === activeModule)?.label || 'Admin Dashboard';

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="admin-sidebar-header">
          <div className="admin-brand">
            <span className="admin-brand-icon">
              <UserCheck size={18} />
            </span>
            <div>
              <strong>Gowthaman D</strong>
              <span>Portfolio CMS</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="admin-nav" aria-label="Admin Modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`admin-nav-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectModule(item.key);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
                {item.key === 'notifications' && unreadCount > 0 && (
                  <span className="nav-count-badge">{unreadCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <Link to="/" className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
            <ExternalLink size={14} />
            <span>View Public Portfolio</span>
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: '100%' }}
            onClick={() => void signOut()}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1>{activeTitle}</h1>
          </div>

          <div className="admin-topbar-right">
            <div className="bell-wrapper">
              <button
                type="button"
                className="icon-btn bell-btn"
                onClick={() => setBellOpen((o) => !o)}
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell size={19} />
                {unreadCount > 0 && <span className="bell-badge">{unreadCount}</span>}
              </button>

              {bellOpen && (
                <div className="bell-dropdown card" role="region" aria-label="Recent notifications">
                  <div className="bell-dropdown-head">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        setBellOpen(false);
                        onSelectModule('notifications');
                      }}
                    >
                      View all
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="muted-sm" style={{ padding: '0.75rem 0' }}>
                      No notifications yet.
                    </p>
                  ) : (
                    <ul className="bell-list">
                      {notifications.slice(0, 5).map((n) => (
                        <li
                          key={n.id}
                          className={`bell-item ${!n.is_read ? 'is-unread' : ''}`}
                          onClick={() => void handleBellItemClick(n)}
                        >
                          <div className="bell-item-title">{n.title}</div>
                          <div className="bell-item-msg">{n.message}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <span className="admin-user-chip" title={user?.email || ''}>
              {user?.email || 'Owner'}
            </span>
          </div>
        </header>

        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
