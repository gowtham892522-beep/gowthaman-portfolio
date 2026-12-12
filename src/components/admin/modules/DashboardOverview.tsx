import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  Briefcase,
  Calendar,
  Eye,
  FileEdit,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { fetchAdminDashboardStats } from '../../../services/portfolioService';
import type { ActivityLog, AdminModuleKey, DashboardStats } from '../../../types/portfolio';

interface DashboardOverviewProps {
  onNavigate: (module: AdminModuleKey) => void;
}

const INITIAL_STATS: DashboardStats = {
  publishedCertificates: 0,
  totalExperiences: 0,
  totalProjects: 0,
  totalSkills: 0,
  totalEducation: 0,
  totalCategories: 0,
  publishedContent: 0,
  draftContent: 0,
  unreadNotifications: 0,
  unreadMessages: 0,
  totalContactEnquiries: 0,
  totalVisits: 0,
  todayVisits: 0,
};

export function DashboardOverview({ onNavigate }: DashboardOverviewProps) {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await fetchAdminDashboardStats(user.id);
      setStats(res.stats);
      setActivities(res.activities);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const statCards = [
    {
      label: 'Total Visits',
      value: stats.totalVisits,
      icon: Eye,
      tone: 'royal',
      target: 'visited' as AdminModuleKey,
    },
    {
      label: "Today's Visits",
      value: stats.todayVisits,
      icon: Calendar,
      tone: 'teal',
      target: 'visited' as AdminModuleKey,
    },
    {
      label: 'Contact Enquiries',
      value: stats.totalContactEnquiries,
      icon: Mail,
      tone: 'navy',
      target: 'enquiries' as AdminModuleKey,
    },
    {
      label: 'Unread Messages',
      value: stats.unreadMessages,
      icon: MailOpen,
      tone: 'rose',
      target: 'enquiries' as AdminModuleKey,
    },
    {
      label: 'Unread Notifications',
      value: stats.unreadNotifications,
      icon: Bell,
      tone: 'amber',
      target: 'notifications' as AdminModuleKey,
    },
    {
      label: 'Published Certificates',
      value: stats.publishedCertificates,
      icon: Award,
      tone: 'violet',
      target: 'certificates' as AdminModuleKey,
    },
    {
      label: 'Total Experiences',
      value: stats.totalExperiences,
      icon: Briefcase,
      tone: 'royal',
      target: 'experience' as AdminModuleKey,
    },
    {
      label: 'Total Projects',
      value: stats.totalProjects,
      icon: FolderKanban,
      tone: 'teal',
      target: 'projects' as AdminModuleKey,
    },
    {
      label: 'Total Skills',
      value: stats.totalSkills,
      icon: Sparkles,
      tone: 'amber',
      target: 'skills' as AdminModuleKey,
    },
    {
      label: 'Education Records',
      value: stats.totalEducation,
      icon: GraduationCap,
      tone: 'navy',
      target: 'education' as AdminModuleKey,
    },
    {
      label: 'Total Categories',
      value: stats.totalCategories,
      icon: Layers,
      tone: 'rose',
      target: 'categories' as AdminModuleKey,
    },
    {
      label: 'Published / Draft',
      value: `${stats.publishedContent} / ${stats.draftContent}`,
      icon: FileEdit,
      tone: 'teal',
      target: 'dashboard' as AdminModuleKey,
    },
  ];

  const quickActions: { label: string; module: AdminModuleKey; icon: typeof Plus }[] = [
    { label: 'Add Experience', module: 'experience', icon: Briefcase },
    { label: 'Add Certificate', module: 'certificates', icon: Award },
    { label: 'Add Skill', module: 'skills', icon: Sparkles },
    { label: 'Add Project', module: 'projects', icon: FolderKanban },
    { label: 'Add Education', module: 'education', icon: GraduationCap },
    { label: 'Generate Resume', module: 'resume', icon: FileText },
  ];

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Portfolio Overview</h2>
          <p className="muted">Live statistics from your Supabase database.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} />
          <span>{loading ? 'Refreshing...' : 'Refresh Stats'}</span>
        </button>
      </div>

      <div className="stats-grid">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              className="card stat-card"
              onClick={() => onNavigate(card.target)}
            >
              <div className={`stat-icon tone-${card.tone}`}>
                <Icon size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-value">{loading ? '—' : card.value}</span>
                <span className="stat-label">{card.label}</span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="dashboard-lower-grid">
        <section className="card">
          <div className="card-header-row">
            <h3>Quick Actions</h3>
          </div>
          <div className="quick-actions-grid">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.label}
                  type="button"
                  className="quick-action-btn"
                  onClick={() => onNavigate(qa.module)}
                >
                  <Icon size={17} />
                  <span>{qa.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-header-row">
            <div className="card-title-icon">
              <Activity size={18} />
              <h3>Recent Activities</h3>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('notifications')}
            >
              Notifications ({stats.unreadNotifications})
            </button>
          </div>
          {activities.length === 0 ? (
            <p className="muted-sm">No activity logs recorded yet.</p>
          ) : (
            <ul className="activity-feed">
              {activities.map((act) => (
                <li key={act.id} className="activity-row">
                  <div>
                    <strong>{act.description}</strong>
                    <div className="muted-sm">
                      {act.entity_type} • {act.action}
                    </div>
                  </div>
                  <time className="muted-sm">
                    {new Date(act.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
