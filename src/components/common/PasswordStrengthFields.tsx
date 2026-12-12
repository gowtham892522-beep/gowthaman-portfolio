import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react';
import { validatePasswordRules } from '../../lib/passwordPolicy';

interface PasswordStrengthFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  passwordLabel?: string;
  confirmLabel?: string;
  passwordInputId?: string;
  confirmInputId?: string;
}

export function PasswordStrengthFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
  passwordLabel = 'Password',
  confirmLabel = 'Confirm Password',
  passwordInputId = 'pw-input',
  confirmInputId = 'pw-confirm-input',
}: PasswordStrengthFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const report = validatePasswordRules(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const showMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="pw-policy-group">
      <div className="form-field">
        <div className="pw-label-row">
          <label htmlFor={passwordInputId}>{passwordLabel}</label>
          <span
            className={`pw-strength-badge strength-${report.strength.toLowerCase()}`}
            data-testid="password-strength-badge"
          >
            Strength: {report.strength}
          </span>
        </div>

        <div className="pw-input-wrap">
          <input
            id={passwordInputId}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Enter a strong password"
            autoComplete="new-password"
            required
          />
          <button
            type="button"
            className="pw-toggle-btn"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      <div className="pw-requirements-panel" aria-live="polite">
        <div className="pw-requirements-title">Password Requirements</div>
        <ul className="pw-requirements-list">
          {report.rules.map((rule) => (
            <li
              key={rule.key}
              className={`pw-req-item ${rule.passed ? 'is-pass' : 'is-fail'}`}
            >
              {rule.passed ? (
                <CheckCircle2 size={15} aria-hidden="true" />
              ) : (
                <XCircle size={15} aria-hidden="true" />
              )}
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="form-field" style={{ marginTop: '0.85rem' }}>
        <label htmlFor={confirmInputId}>{confirmLabel}</label>
        <div className="pw-input-wrap">
          <input
            id={confirmInputId}
            type={showConfirm ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => onConfirmPasswordChange(e.target.value)}
            placeholder="Re-enter password"
            autoComplete="new-password"
            required
          />
          <button
            type="button"
            className="pw-toggle-btn"
            onClick={() => setShowConfirm((s) => !s)}
            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
          >
            {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <div className="pw-confirm-status" aria-live="polite">
          {passwordsMatch ? (
            <span className="pw-req-item is-pass">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Passwords match</span>
            </span>
          ) : showMismatch ? (
            <span className="pw-req-item is-fail">
              <XCircle size={15} aria-hidden="true" />
              <span>Passwords do not match</span>
            </span>
          ) : (
            <span className="pw-req-item is-fail">
              <XCircle size={15} aria-hidden="true" />
              <span>Please confirm your password</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
