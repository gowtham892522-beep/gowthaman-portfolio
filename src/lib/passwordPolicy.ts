export const FIXED_ADMIN_EMAIL = 'gowtham892522@gmail.com';

export function isFixedAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === FIXED_ADMIN_EMAIL.toLowerCase();
}

export interface PasswordRuleResult {
  key: 'minLength' | 'lowercase' | 'uppercase' | 'number' | 'special';
  label: string;
  passed: boolean;
}

export type PasswordStrengthLabel = 'Weak' | 'Medium' | 'Strong';

export interface PasswordValidationReport {
  rules: PasswordRuleResult[];
  passedCount: number;
  allValid: boolean;
  strength: PasswordStrengthLabel;
}

export function validatePasswordRules(password: string): PasswordValidationReport {
  const rules: PasswordRuleResult[] = [
    {
      key: 'minLength',
      label: 'Minimum 8 characters',
      passed: password.length >= 8,
    },
    {
      key: 'lowercase',
      label: 'At least one lowercase letter (a–z)',
      passed: /[a-z]/.test(password),
    },
    {
      key: 'uppercase',
      label: 'At least one uppercase letter (A–Z)',
      passed: /[A-Z]/.test(password),
    },
    {
      key: 'number',
      label: 'At least one number (0–9)',
      passed: /[0-9]/.test(password),
    },
    {
      key: 'special',
      label: 'At least one special character (@, #, $, %, !, &)',
      passed: /[@#$%!&]/.test(password),
    },
  ];

  const passedCount = rules.filter((r) => r.passed).length;
  const allValid = passedCount === rules.length;
  const strength: PasswordStrengthLabel = allValid
    ? 'Strong'
    : passedCount >= 3
      ? 'Medium'
      : 'Weak';

  return { rules, passedCount, allValid, strength };
}

export function addSixCalendarMonths(fromDate: Date): Date {
  const result = new Date(fromDate.getTime());
  const targetMonth = result.getMonth() + 6;
  const targetDay = result.getDate();
  result.setDate(1);
  result.setMonth(targetMonth);
  const maxDayInMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(targetDay, maxDayInMonth));
  return result;
}

export interface PasswordRenewalEvaluation {
  daysRemaining: number;
  status: 'active' | 'due_30d' | 'due_7d' | 'due_1d' | 'due_today' | 'overdue';
  milestone: '30d' | '7d' | '1d' | 'due' | 'overdue' | null;
  bannerMessage: string | null;
}

export function evaluatePasswordRenewal(
  nextDueAt: string | Date,
  now: Date = new Date()
): PasswordRenewalEvaluation {
  const dueDate = typeof nextDueAt === 'string' ? new Date(nextDueAt) : nextDueAt;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDue = new Date(
    dueDate.getFullYear(),
    dueDate.getMonth(),
    dueDate.getDate()
  ).getTime();

  const daysRemaining = Math.round((startOfDue - startOfToday) / 86_400_000);

  if (daysRemaining < 0) {
    return {
      daysRemaining,
      status: 'overdue',
      milestone: 'overdue',
      bannerMessage: `Password renewal is overdue by ${Math.abs(daysRemaining)} day(s). Please update your password.`,
    };
  }
  if (daysRemaining === 0) {
    return {
      daysRemaining: 0,
      status: 'due_today',
      milestone: 'due',
      bannerMessage: 'Your 6-month password renewal is due today.',
    };
  }
  if (daysRemaining <= 1) {
    return {
      daysRemaining,
      status: 'due_1d',
      milestone: '1d',
      bannerMessage: 'Password renewal reminder: 1 day remaining before expiry.',
    };
  }
  if (daysRemaining <= 7) {
    return {
      daysRemaining,
      status: 'due_7d',
      milestone: '7d',
      bannerMessage: `Password renewal reminder: ${daysRemaining} days remaining before expiry.`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      daysRemaining,
      status: 'due_30d',
      milestone: '30d',
      bannerMessage: `Password renewal reminder: ${daysRemaining} days remaining before expiry.`,
    };
  }

  return {
    daysRemaining,
    status: 'active',
    milestone: null,
    bannerMessage: null,
  };
}
