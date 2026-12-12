import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  LogOut,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { localPortfolioApi } from '../../../lib/localPortfolioDb';
import { parseBackupJson } from '../../../lib/migrationBackup';
import {
  FIXED_ADMIN_EMAIL,
  evaluatePasswordRenewal,
  validatePasswordRules,
} from '../../../lib/passwordPolicy';
import { isLocalDbModeAllowed, isSupabaseConfigured } from '../../../lib/supabase';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchNotificationPreferences,
  adminFetchSecuritySettings,
  adminUpsertNotificationPreferences,
  importBackupToSupabase,
  logActivity,
} from '../../../services/portfolioService';
import type { AdminSecuritySettings, NotificationPreferences } from '../../../types/portfolio';
import { PasswordStrengthFields } from '../../common/PasswordStrengthFields';

export function AccountSettingsManager() {
  const { user, isAdmin, signOut, updateAdminPassword } = useAuth();
  const { notify } = useNotifications();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updating, setUpdating] = useState(false);

  const [securitySettings, setSecuritySettings] = useState<AdminSecuritySettings | null>(null);
  const [prefs, setPrefs] = useState<Omit<NotificationPreferences, 'updated_at'>>({
    user_id: user?.id || '',
    in_app_enabled: true,
    email_on_contact: false,
    email_on_password_renewal: false,
    notification_email: FIXED_ADMIN_EMAIL,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [importSummary, setImportSummary] = useState<Record<string, number> | null>(null);

  const loadSecurity = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [sec, np] = await Promise.all([
        adminFetchSecuritySettings(user.id),
        adminFetchNotificationPreferences(user.id),
      ]);
      setSecuritySettings(sec);
      if (np) {
        setPrefs({
          user_id: np.user_id,
          in_app_enabled: np.in_app_enabled,
          email_on_contact: np.email_on_contact,
          email_on_password_renewal: np.email_on_password_renewal,
          notification_email: np.notification_email || FIXED_ADMIN_EMAIL,
        });
      }
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  }, [user?.id, notify]);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  const pwReport = validatePasswordRules(newPassword);
  const canSubmit = pwReport.allValid && newPassword === confirmPassword;

  const renewalEval = securitySettings?.next_password_due_at
    ? evaluatePasswordRenewal(securitySettings.next_password_due_at)
    : null;

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      await notify({
        type: 'warning',
        message: 'Please satisfy all 5 password requirements and confirm both passwords match.',
      });
      return;
    }

    setUpdating(true);
    try {
      const res = await updateAdminPassword(newPassword);
      if (!res.ok) {
        await notify({ type: 'error', message: res.error || 'Unable to update password.' });
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      if (user?.id) {
        await logActivity(user.id, 'update', 'security', 'Updated Admin password (6-month renewal reset)');
      }
      await notify({
        type: 'success',
        title: 'Password Updated',
        message: 'Admin password updated successfully! Next 6-month renewal date scheduled.',
        category: 'security',
        persistToDatabase: true,
        userId: user?.id,
      });
      await loadSecurity();
    } finally {
      setUpdating(false);
    }
  };

  const handleSavePrefs = async () => {
    if (!user?.id) return;
    setSavingPrefs(true);
    try {
      await adminUpsertNotificationPreferences({
        ...prefs,
        user_id: user.id,
        notification_email: FIXED_ADMIN_EMAIL,
      });
      await notify({
        type: 'success',
        message: 'Notification preferences saved.',
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleExportLocalBackup = async () => {
    try {
      const backup = localPortfolioApi.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gowthaman-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await notify({
        type: 'success',
        title: 'Local Backup Exported',
        message: 'Local database JSON backup downloaded. Local data has been preserved untouched.',
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const handleImportBackupToCloud = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id) return;

    setImportingBackup(true);
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      const { importedCounts } = await importBackupToSupabase(parsed, user.id);
      setImportSummary(importedCounts);
      await logActivity(user.id, 'import', 'migration', 'Imported local portfolio backup to Supabase');
      await notify({
        type: 'success',
        title: 'Supabase Migration Import Complete',
        message: 'Backup records imported to Supabase PostgreSQL without duplicates.',
        category: 'system',
        persistToDatabase: true,
        userId: user.id,
      });
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setImportingBackup(false);
    }
  };

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Account &amp; Security Settings</h2>
          <p className="muted">
            Single-owner Admin credentials ({FIXED_ADMIN_EMAIL}), 6-month password renewal schedule, and alert preferences.
          </p>
        </div>
      </div>

      {renewalEval?.bannerMessage && (
        <div
          className={`inline-banner ${
            renewalEval.status === 'overdue' || renewalEval.status === 'due_today'
              ? 'banner-error'
              : 'banner-warning'
          }`}
        >
          <AlertTriangle size={18} />
          <span>{renewalEval.bannerMessage}</span>
        </div>
      )}

      <div className="cards-grid-2">
        <div className="card">
          <div className="card-title-icon">
            <ShieldCheck size={18} className="text-teal" />
            <h3>Fixed Single Admin Account</h3>
          </div>
          <div className="detail-kv-list">
            <div>
              <span className="muted-sm">Fixed Owner Email / Username (Locked)</span>
              <strong>{FIXED_ADMIN_EMAIL}</strong>
            </div>
            <div>
              <span className="muted-sm">User ID</span>
              <code>{user?.id || '—'}</code>
            </div>
            <div>
              <span className="muted-sm">Authorization</span>
              <span className="soft-badge badge-teal">
                <CheckCircle2 size={13} /> {isAdmin ? 'Verified Sole Portfolio Owner' : 'Restricted'}
              </span>
            </div>
            <div>
              <span className="muted-sm">Last Password Changed</span>
              <strong>
                {securitySettings?.password_changed_at
                  ? new Date(securitySettings.password_changed_at).toLocaleDateString()
                  : 'Recorded upon first change'}
              </strong>
            </div>
            <div>
              <span className="muted-sm">Next 6-Month Password Renewal Date</span>
              <strong className="card-title-icon" style={{ marginBottom: 0 }}>
                <Calendar size={15} className="text-royal" />
                <span>
                  {securitySettings?.next_password_due_at
                    ? `${new Date(securitySettings.next_password_due_at).toLocaleDateString()} (${
                        renewalEval ? `${renewalEval.daysRemaining} days left` : 'Active'
                      })`
                    : 'Scheduled 6 months from change'}
                </span>
              </strong>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: '1.1rem' }}
            onClick={() => void signOut()}
          >
            <LogOut size={15} />
            <span>Sign Out of Admin Portal</span>
          </button>
        </div>

        <form className="card form-card" onSubmit={handlePasswordChange} noValidate>
          <div className="card-title-icon">
            <KeyRound size={18} className="text-royal" />
            <h3>Change Owner Password</h3>
          </div>

          <PasswordStrengthFields
            password={newPassword}
            confirmPassword={confirmPassword}
            onPasswordChange={setNewPassword}
            onConfirmPasswordChange={setConfirmPassword}
            passwordLabel="New Password"
            confirmLabel="Confirm New Password"
            passwordInputId="account-new-pw"
            confirmInputId="account-confirm-pw"
          />

          <button
            type="submit"
            className="btn btn-primary"
            disabled={updating || !canSubmit}
          >
            {updating ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>
      </div>

      <div className="card form-card" style={{ marginTop: '1.25rem' }}>
        <div className="card-title-icon">
          <Bell size={18} className="text-violet" />
          <h3>Notification &amp; Email Preferences</h3>
        </div>

        <div className="form-row-2">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={prefs.in_app_enabled}
              onChange={(e) => setPrefs((p) => ({ ...p, in_app_enabled: e.target.checked }))}
            />
            <span>In-App Admin Notifications (Bell &amp; Realtime History)</span>
          </label>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={prefs.email_on_contact}
              onChange={(e) => setPrefs((p) => ({ ...p, email_on_contact: e.target.checked }))}
            />
            <span>Email Alert on New Contact Message (via Supabase Edge Function)</span>
          </label>
        </div>

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={prefs.email_on_password_renewal}
            onChange={(e) =>
              setPrefs((p) => ({ ...p, email_on_password_renewal: e.target.checked }))
            }
          />
          <span>Email Reminder for 6-Month Password Renewal</span>
        </label>

        <p className="muted-sm">
          Target email: <strong>{FIXED_ADMIN_EMAIL}</strong>. Note: Email delivery requires deploying the{' '}
          <code>notify-contact-email</code> Supabase Edge Function with a configured{' '}
          <code>RESEND_API_KEY</code> secret. In-app notifications always work immediately.
        </p>

        <div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={savingPrefs}
            onClick={() => void handleSavePrefs()}
          >
            {savingPrefs ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>

      <div className="card form-card" style={{ marginTop: '1.25rem' }}>
        <div className="card-title-icon">
          <Database size={18} className="text-teal" />
          <h3>Database Backup &amp; Supabase Migration</h3>
        </div>
        <p className="muted-sm">
          Export your current browser local CMS database as a verified JSON backup (local data is
          never deleted automatically), then import it idempotently into live Supabase PostgreSQL
          once authenticated in production or staging.
        </p>

        <div className="action-row" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          {isLocalDbModeAllowed && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleExportLocalBackup()}
            >
              <Download size={15} />
              <span>Export Local Database Backup (.json)</span>
            </button>
          )}

          {isSupabaseConfigured ? (
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={15} />
              <span>{importingBackup ? 'Importing...' : 'Import Backup JSON to Supabase'}</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportBackupToCloud(e)}
                disabled={importingBackup}
                hidden
              />
            </label>
          ) : (
            <span className="soft-badge badge-amber">
              Connect live Supabase (.env) to enable Cloud Import
            </span>
          )}
        </div>

        {importSummary && (
          <div className="inline-banner banner-info" style={{ marginTop: '0.75rem' }}>
            <span>
              Imported counts:{' '}
              {Object.entries(importSummary)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
