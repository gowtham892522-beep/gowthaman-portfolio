import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { FIXED_ADMIN_EMAIL, validatePasswordRules } from '../../lib/passwordPolicy';
import {
  isLocalDbModeAllowed,
  isMissingProductionConfig,
  isSupabaseConfigured,
} from '../../lib/supabase';
import { fetchLoginRenewalHint } from '../../services/portfolioService';
import { PasswordStrengthFields } from '../common/PasswordStrengthFields';

type AuthMode = 'signin' | 'initial_setup' | 'forgot';

export function AdminLoginPage() {
  const {
    signIn,
    setupInitialPassword,
    sendPasswordRecovery,
    updateAdminPassword,
    passwordRecoveryMode,
    authError,
  } = useAuth();
  const { notify } = useNotifications();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [renewalHint, setRenewalHint] = useState<{
    has_owner: boolean;
    renewal_due: boolean;
    renewal_status?: string;
    days_remaining?: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLoginRenewalHint().then((hint) => {
      if (active) setRenewalHint(hint);
    });
    return () => {
      active = false;
    };
  }, []);

  const pwReport = validatePasswordRules(password);
  const canSubmitNewPassword = pwReport.allValid && password === confirmPassword;

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await signIn(FIXED_ADMIN_EMAIL, password);
      if (!res.ok) {
        await notify({
          type: 'error',
          title: 'Sign In Failed',
          message: res.error || 'Permission denied.',
        });
      } else {
        await notify({
          type: 'success',
          title: 'Welcome Back',
          message: 'Signed in to Admin CMS.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitialSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitNewPassword) {
      await notify({
        type: 'warning',
        message: 'Please satisfy all 5 password requirements and confirm your password.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await setupInitialPassword(password);
      if (!res.ok) {
        await notify({
          type: 'error',
          title: 'Initial Setup Failed',
          message: res.error || 'Could not establish initial password.',
        });
      } else if (res.needsEmailConfirmation) {
        await notify({
          type: 'info',
          title: 'Verify Email',
          message: `Confirmation link sent to ${FIXED_ADMIN_EMAIL}. Verify your email to activate Admin access.`,
        });
        setMode('signin');
      } else {
        await notify({
          type: 'success',
          title: 'Password Established',
          message: 'Initial Admin password configured securely in Supabase Auth.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await sendPasswordRecovery();
      if (!res.ok) {
        await notify({
          type: 'error',
          title: 'Recovery Failed',
          message: res.error || 'Unable to send recovery email.',
        });
      } else {
        await notify({
          type: 'success',
          title: 'Recovery Email Sent',
          message: `Password reset instructions sent to ${FIXED_ADMIN_EMAIL}.`,
        });
        setMode('signin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoveryUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitNewPassword) return;
    setSubmitting(true);
    try {
      const res = await updateAdminPassword(password);
      if (!res.ok) {
        await notify({
          type: 'error',
          title: 'Password Reset Failed',
          message: res.error || 'Unable to update password.',
        });
      } else {
        setPassword('');
        setConfirmPassword('');
        await notify({
          type: 'success',
          title: 'Password Reset Complete',
          message: 'Your Admin password has been updated with a fresh 6-month renewal period.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-shell">
      <div className="admin-login-card card">
        <div className="admin-login-header">
          <span className="admin-login-badge">
            <ShieldCheck size={22} />
          </span>
          <h1>Admin Portal</h1>
          <p className="muted">
            Single-owner access restricted strictly to <strong>{FIXED_ADMIN_EMAIL}</strong>.
          </p>
        </div>

        {isLocalDbModeAllowed && (
          <div className="setup-checklist-box" role="region" aria-label="Local database mode notice">
            <div className="setup-checklist-title">
              <Database size={16} />
              <strong>Local Development Database Active</strong>
            </div>
            <p className="muted-sm">
              Running against browser local persistence for <code>{FIXED_ADMIN_EMAIL}</code>. Use{' '}
              <strong>Initial Setup</strong> to establish your own strong password. Connect{' '}
              <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code>.env</code> and run migrations <code>001</code>–<code>006</code> for cloud Supabase deployment.
            </p>
          </div>
        )}

        {isMissingProductionConfig && (
          <div className="inline-banner banner-error" role="alert">
            <AlertTriangle size={16} />
            <span>
              Supabase environment variables (<code>VITE_SUPABASE_URL</code>,{' '}
              <code>VITE_SUPABASE_ANON_KEY</code>) are missing in production. Local database fallback
              is disabled in production. Configure them in Vercel Project Settings and redeploy.
            </span>
          </div>
        )}

        {renewalHint?.renewal_due && (
          <div className="inline-banner banner-warning" role="status">
            <AlertTriangle size={16} />
            <span>
              {renewalHint.renewal_status === 'overdue'
                ? '6-month Admin password renewal is overdue. Please change your password after signing in.'
                : `6-month Admin password renewal due (${renewalHint.days_remaining ?? 0} day(s) left).`}
            </span>
          </div>
        )}

        {authError && (
          <div className="inline-banner banner-error" role="alert">
            <span>{authError}</span>
          </div>
        )}

        {passwordRecoveryMode ? (
          <form onSubmit={handleRecoveryUpdate} className="admin-login-form" noValidate>
            <div className="inline-banner banner-info">
              <KeyRound size={16} />
              <span>Verified recovery session active. Set a new strong password below.</span>
            </div>

            <PasswordStrengthFields
              password={password}
              confirmPassword={confirmPassword}
              onPasswordChange={setPassword}
              onConfirmPasswordChange={setConfirmPassword}
              passwordLabel="New Admin Password"
              confirmLabel="Confirm New Password"
              passwordInputId="recovery-pw"
              confirmInputId="recovery-confirm"
            />

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || !canSubmitNewPassword}
            >
              <KeyRound size={16} aria-hidden="true" />
              <span>{submitting ? 'Updating Password...' : 'Save New Password'}</span>
            </button>
          </form>
        ) : (
          <>
            <div className="auth-mode-tabs" role="tablist" aria-label="Admin authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`auth-mode-tab ${mode === 'signin' ? 'is-active' : ''}`}
                onClick={() => setMode('signin')}
              >
                Sign In
              </button>
              {!renewalHint?.has_owner && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'initial_setup'}
                  className={`auth-mode-tab ${mode === 'initial_setup' ? 'is-active' : ''}`}
                  onClick={() => setMode('initial_setup')}
                >
                  Initial Setup
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'forgot'}
                className={`auth-mode-tab ${mode === 'forgot' ? 'is-active' : ''}`}
                onClick={() => setMode('forgot')}
              >
                Forgot Password
              </button>
            </div>

            {mode === 'signin' && (
              <form onSubmit={handleSignIn} className="admin-login-form" noValidate>
                <div className="form-field">
                  <label htmlFor="admin-email">Fixed Owner Username</label>
                  <input
                    id="admin-email"
                    type="email"
                    value={FIXED_ADMIN_EMAIL}
                    readOnly
                    className="readonly-email-input"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="admin-password">Password</label>
                  <input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter owner password"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={submitting || isMissingProductionConfig}
                >
                  <LogIn size={16} aria-hidden="true" />
                  <span>{submitting ? 'Authenticating...' : 'Sign In to Dashboard'}</span>
                </button>
              </form>
            )}

            {mode === 'initial_setup' && (
              <form onSubmit={handleInitialSetup} className="admin-login-form" noValidate>
                <div className="form-field">
                  <label htmlFor="setup-email">Fixed Owner Username</label>
                  <input
                    id="setup-email"
                    type="email"
                    value={FIXED_ADMIN_EMAIL}
                    readOnly
                    className="readonly-email-input"
                  />
                </div>

                <PasswordStrengthFields
                  password={password}
                  confirmPassword={confirmPassword}
                  onPasswordChange={setPassword}
                  onConfirmPasswordChange={setConfirmPassword}
                  passwordLabel="Create Initial Password"
                  confirmLabel="Confirm Initial Password"
                  passwordInputId="setup-pw"
                  confirmInputId="setup-confirm"
                />

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={submitting || !canSubmitNewPassword || isMissingProductionConfig}
                >
                  <KeyRound size={16} aria-hidden="true" />
                  <span>{submitting ? 'Creating Account...' : 'Create Initial Password'}</span>
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="admin-login-form" noValidate>
                <div className="form-field">
                  <label htmlFor="recovery-email">Recovery Email (Fixed Owner)</label>
                  <input
                    id="recovery-email"
                    type="email"
                    value={FIXED_ADMIN_EMAIL}
                    readOnly
                    className="readonly-email-input"
                  />
                </div>
                <p className="muted-sm">
                  Supabase Auth will email a verified password reset link to{' '}
                  <strong>{FIXED_ADMIN_EMAIL}</strong>. No old password is required during recovery.
                </p>
                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={submitting || !isSupabaseConfigured}
                >
                  <Mail size={16} aria-hidden="true" />
                  <span>{submitting ? 'Sending Link...' : 'Send Recovery Email'}</span>
                </button>
              </form>
            )}
          </>
        )}

        <div className="admin-login-footer">
          <div className="security-note">
            <Lock size={13} aria-hidden="true" />
            <span>Protected by Supabase Auth & PostgreSQL Row Level Security</span>
          </div>
          <Link to="/" className="back-public-link">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Public Portfolio</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
