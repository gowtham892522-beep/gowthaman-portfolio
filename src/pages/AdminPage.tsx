import { useState } from 'react';
import { AdminLayout } from '../components/admin/AdminLayout';
import { AdminLoginPage } from '../components/admin/AdminLoginPage';
import { AboutManager } from '../components/admin/modules/AboutManager';
import { AccountSettingsManager } from '../components/admin/modules/AccountSettingsManager';
import { CareerProfileManager } from '../components/admin/modules/CareerProfileManager';
import { CategoryManager } from '../components/admin/modules/CategoryManager';
import { CertificatesManager } from '../components/admin/modules/CertificatesManager';
import { ContactEnquiriesManager } from '../components/admin/modules/ContactEnquiriesManager';
import { DashboardOverview } from '../components/admin/modules/DashboardOverview';
import { EducationManager } from '../components/admin/modules/EducationManager';
import { ExperienceManager } from '../components/admin/modules/ExperienceManager';
import { LanguagesManager } from '../components/admin/modules/LanguagesManager';
import { NotificationsManager } from '../components/admin/modules/NotificationsManager';
import { ProfileManager } from '../components/admin/modules/ProfileManager';
import { ProjectsManager } from '../components/admin/modules/ProjectsManager';
import { ResumeBuilder } from '../components/admin/modules/ResumeBuilder';
import { SiteSettingsManager } from '../components/admin/modules/SiteSettingsManager';
import { SkillsManager } from '../components/admin/modules/SkillsManager';
import { SnapshotManager } from '../components/admin/modules/SnapshotManager';
import { TrashManager } from '../components/admin/modules/TrashManager';
import { VisitedListManager } from '../components/admin/modules/VisitedListManager';
import { useAuth } from '../context/AuthContext';
import type { AdminModuleKey } from '../types/portfolio';

export function AdminPage() {
  const { user, isAdmin, loading, passwordRecoveryMode } = useAuth();
  const [activeModule, setActiveModule] = useState<AdminModuleKey>('dashboard');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="admin-login-shell">
        <div className="loading-state">
          <div className="spinner" aria-hidden="true" />
          <p>Verifying admin session...</p>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin || passwordRecoveryMode) {
    return <AdminLoginPage />;
  }

  const openContactSubmission = (submissionId?: string | null) => {
    setSelectedSubmissionId(submissionId ?? null);
    setActiveModule('enquiries');
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardOverview onNavigate={setActiveModule} />;
      case 'profile':
        return <ProfileManager />;
      case 'about':
        return <AboutManager />;
      case 'snapshots':
        return <SnapshotManager />;
      case 'experience':
        return <ExperienceManager />;
      case 'skills':
        return <SkillsManager />;
      case 'education':
        return <EducationManager />;
      case 'projects':
        return <ProjectsManager />;
      case 'certificates':
        return <CertificatesManager />;
      case 'languages':
        return <LanguagesManager />;
      case 'resume':
        return <ResumeBuilder onNavigate={setActiveModule} />;
      case 'categories':
        return <CategoryManager />;
      case 'career':
        return <CareerProfileManager />;
      case 'visited':
        return <VisitedListManager />;
      case 'enquiries':
        return <ContactEnquiriesManager initialSubmissionId={selectedSubmissionId} />;
      case 'notifications':
        return <NotificationsManager onOpenContactSubmission={openContactSubmission} />;
      case 'trash':
        return <TrashManager />;
      case 'settings':
        return <SiteSettingsManager />;
      case 'account':
        return <AccountSettingsManager />;
      default:
        return <DashboardOverview onNavigate={setActiveModule} />;
    }
  };

  return (
    <AdminLayout
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      onOpenContactSubmission={openContactSubmission}
    >
      {renderModule()}
    </AdminLayout>
  );
}
