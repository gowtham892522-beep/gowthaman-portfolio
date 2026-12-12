import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { PasswordStrengthFields } from '../components/common/PasswordStrengthFields';
import {
  FIXED_ADMIN_EMAIL,
  addSixCalendarMonths,
  evaluatePasswordRenewal,
  isFixedAdminEmail,
  validatePasswordRules,
} from '../lib/passwordPolicy';

function PasswordHarness() {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  return (
    <PasswordStrengthFields
      password={pw}
      confirmPassword={confirm}
      onPasswordChange={setPw}
      onConfirmPasswordChange={setConfirm}
    />
  );
}

describe('Password Strength Policy, Live UI Indicators & 6-Month Renewal', () => {
  it('locks Admin email strictly to gowtham892522@gmail.com', () => {
    expect(FIXED_ADMIN_EMAIL).toBe('gowtham892522@gmail.com');
    expect(isFixedAdminEmail('gowtham892522@gmail.com')).toBe(true);
    expect(isFixedAdminEmail('GOWTHAM892522@GMAIL.COM')).toBe(true);
    expect(isFixedAdminEmail('other@example.com')).toBe(false);
  });

  it('validates all 5 password requirements and strength tiers accurately', () => {
    const weak = validatePasswordRules('abc');
    expect(weak.allValid).toBe(false);
    expect(weak.strength).toBe('Weak');

    const medium = validatePasswordRules('Gowtham1');
    expect(medium.allValid).toBe(false);
    expect(medium.strength).toBe('Medium');

    const strong = validatePasswordRules('Gowtham@123');
    expect(strong.allValid).toBe(true);
    expect(strong.strength).toBe('Strong');
  });

  it('updates live red crosses / green ticks and confirm password status as user types', () => {
    render(<PasswordHarness />);

    const pwInput = screen.getByLabelText('Password');
    const confirmInput = screen.getByLabelText('Confirm Password');

    // Initially Weak & failing all 5 rules
    expect(screen.getByTestId('password-strength-badge')).toHaveTextContent('Strength: Weak');
    expect(document.querySelectorAll('.pw-req-item.is-fail').length).toBeGreaterThanOrEqual(5);

    // Type example password Gowtham@123 -> all 5 rules green + Strong
    fireEvent.change(pwInput, { target: { value: 'Gowtham@123' } });
    expect(screen.getByTestId('password-strength-badge')).toHaveTextContent('Strength: Strong');
    expect(screen.getByText('Minimum 8 characters').closest('li')).toHaveClass('is-pass');
    expect(screen.getByText('At least one lowercase letter (a–z)').closest('li')).toHaveClass('is-pass');
    expect(screen.getByText('At least one uppercase letter (A–Z)').closest('li')).toHaveClass('is-pass');
    expect(screen.getByText('At least one number (0–9)').closest('li')).toHaveClass('is-pass');
    expect(
      screen.getByText('At least one special character (@, #, $, %, !, &)').closest('li')
    ).toHaveClass('is-pass');

    // Mismatching confirm password
    fireEvent.change(confirmInput, { target: { value: 'Gowtham@999' } });
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    // Matching confirm password
    fireEvent.change(confirmInput, { target: { value: 'Gowtham@123' } });
    expect(screen.getByText('Passwords match')).toBeInTheDocument();
  });

  it('calculates exact 6-calendar-month renewal date and reminder milestones', () => {
    const start = new Date(2026, 0, 31); // Jan 31, 2026
    const due = addSixCalendarMonths(start);
    expect(due.getFullYear()).toBe(2026);
    expect(due.getMonth()).toBe(6); // July
    expect(due.getDate()).toBe(31);

    const aug31 = new Date(2026, 7, 31); // Aug 31, 2026
    const feb = addSixCalendarMonths(aug31);
    expect(feb.getFullYear()).toBe(2027);
    expect(feb.getMonth()).toBe(1); // Feb 28, 2027
    expect(feb.getDate()).toBe(28);

    const dueBase = new Date(2026, 6, 31);
    expect(evaluatePasswordRenewal(dueBase, new Date(2026, 6, 1)).milestone).toBe('30d');
    expect(evaluatePasswordRenewal(dueBase, new Date(2026, 6, 24)).milestone).toBe('7d');
    expect(evaluatePasswordRenewal(dueBase, new Date(2026, 6, 30)).milestone).toBe('1d');
    expect(evaluatePasswordRenewal(dueBase, new Date(2026, 6, 31)).milestone).toBe('due');
    expect(evaluatePasswordRenewal(dueBase, new Date(2026, 7, 2)).milestone).toBe('overdue');
  });
});
