import { SETUP_BASELINE_PORTFOLIO } from '../data/setupBaselinePortfolio';
import { buildLocalDatabaseBackup, type LocalDatabaseBackup } from './migrationBackup';
import {
  FIXED_ADMIN_EMAIL,
  addSixCalendarMonths,
  evaluatePasswordRenewal,
  isFixedAdminEmail,
  validatePasswordRules,
} from './passwordPolicy';
import type {
  ActivityLog,
  AdminSecuritySettings,
  CareerProfile,
  Category,
  Certificate,
  ContactSubmission,
  CustomContent,
  Education,
  Experience,
  Language,
  NotificationPreferences,
  NotificationRecord,
  ProfessionalSnapshot,
  Profile,
  Project,
  PublicPortfolioData,
  ResumeSettings,
  SiteSettings,
  Skill,
  VisitorCleanupExecutionResult,
  VisitorCleanupLog,
  VisitorCleanupMode,
  VisitorEvent,
  VisitorRetentionSettings,
  VisitorRetentionStatusSummary,
} from '../types/portfolio';

const DB_STORAGE_KEY = 'gowthaman_local_cms_db_v1';
const AUTH_STORAGE_KEY = 'gowthaman_local_auth_v1';
const LOCAL_OWNER_UID = 'local-owner-gowtham892522';

export type LocalTableName =
  | 'profiles'
  | 'categories'
  | 'experiences'
  | 'skills'
  | 'education'
  | 'projects'
  | 'certificates'
  | 'languages'
  | 'custom_contents'
  | 'professional_snapshots'
  | 'career_profiles'
  | 'resume_settings'
  | 'site_settings'
  | 'notifications'
  | 'activity_logs'
  | 'contact_submissions'
  | 'visitor_events';

export interface LocalDbSchema {
  profiles: Profile[];
  categories: Category[];
  experiences: Experience[];
  skills: Skill[];
  education: Education[];
  projects: Project[];
  certificates: Certificate[];
  languages: Language[];
  custom_contents: CustomContent[];
  professional_snapshots: ProfessionalSnapshot[];
  career_profiles: CareerProfile[];
  resume_settings: ResumeSettings[];
  site_settings: SiteSettings[];
  notifications: NotificationRecord[];
  activity_logs: ActivityLog[];
  contact_submissions: ContactSubmission[];
  visitor_events: VisitorEvent[];
  visitor_retention_settings?: VisitorRetentionSettings | null;
  visitor_cleanup_logs?: VisitorCleanupLog[];
  admin_security_settings: AdminSecuritySettings | null;
  notification_preferences: NotificationPreferences;
}

interface LocalAuthRecord {
  email: string;
  salt: string;
  passwordHash: string;
  sessionActive: boolean;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for test environments lacking subtle
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function createInitialDb(): LocalDbSchema {
  const base = structuredClone(SETUP_BASELINE_PORTFOLIO);
  const nowIso = new Date().toISOString();

  return {
    profiles: base.profile ? [{ ...base.profile, user_id: LOCAL_OWNER_UID }] : [],
    categories: base.categories.map((c) => ({ ...c, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    experiences: base.experiences.map((e) => ({ ...e, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    skills: base.skills.map((s) => ({ ...s, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    education: base.education.map((ed) => ({ ...ed, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    projects: base.projects.map((p) => ({ ...p, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    certificates: base.certificates.map((c) => ({ ...c, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    languages: base.languages.map((l) => ({ ...l, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    custom_contents: base.customContents.map((cc) => ({ ...cc, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    professional_snapshots: base.snapshots.map((sn) => ({ ...sn, user_id: LOCAL_OWNER_UID, deleted_at: null })),
    career_profiles: base.careerProfile ? [{ ...base.careerProfile, user_id: LOCAL_OWNER_UID }] : [],
    resume_settings: base.resumeSettings ? [{ ...base.resumeSettings, user_id: LOCAL_OWNER_UID }] : [],
    site_settings: base.siteSettings ? [{ ...base.siteSettings, user_id: LOCAL_OWNER_UID }] : [],
    notifications: [],
    activity_logs: [],
    contact_submissions: [],
    visitor_events: [],
    visitor_retention_settings: {
      id: makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      retention_days: 30,
      auto_cleanup_enabled: true,
      last_cleanup_at: null,
      last_cleanup_deleted_count: 0,
      last_cleanup_type: null,
      updated_at: nowIso,
    },
    visitor_cleanup_logs: [],
    admin_security_settings: null,
    notification_preferences: {
      user_id: LOCAL_OWNER_UID,
      in_app_enabled: true,
      email_on_contact: false,
      email_on_password_renewal: false,
      notification_email: FIXED_ADMIN_EMAIL,
      updated_at: nowIso,
    },
  };
}

function readDb(): LocalDbSchema {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const init = createInitialDb();
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbSchema>;
    const fallback = createInitialDb();
    return {
      ...fallback,
      ...parsed,
    };
  } catch {
    return createInitialDb();
  }
}

function writeDb(db: LocalDbSchema): void {
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors in restricted test sandboxes
  }
}

function readAuth(): LocalAuthRecord | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalAuthRecord) : null;
  } catch {
    return null;
  }
}

function writeAuth(auth: LocalAuthRecord | null): void {
  try {
    if (!auth) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    }
  } catch {
    // ignore
  }
}

export function localSyncRenewalReminders(): {
  has_owner: boolean;
  renewal_due: boolean;
  renewal_status?: string;
  days_remaining?: number;
} {
  const auth = readAuth();
  const db = readDb();
  if (!auth || !db.admin_security_settings) {
    return { has_owner: Boolean(auth), renewal_due: false };
  }
  const sec = db.admin_security_settings;
  const evalRes = evaluatePasswordRenewal(sec.next_password_due_at);
  sec.renewal_status = evalRes.status;

  if (
    evalRes.milestone &&
    (sec.last_reminder_stage !== evalRes.milestone ||
      (evalRes.milestone === 'overdue' &&
        (!sec.last_reminder_sent_at ||
          Date.now() - new Date(sec.last_reminder_sent_at).getTime() > 7 * 86_400_000)))
  ) {
    const nowIso = new Date().toISOString();
    db.notifications.unshift({
      id: makeUuid(),
      user_id: LOCAL_OWNER_UID,
      title:
        evalRes.milestone === 'overdue'
          ? 'Password Renewal Overdue'
          : '6-Month Password Renewal Reminder',
      message: evalRes.bannerMessage || 'Please renew your Admin password.',
      notification_type:
        evalRes.milestone === 'overdue' || evalRes.milestone === 'due' ? 'warning' : 'info',
      category: 'security',
      is_read: false,
      created_at: nowIso,
    });
    sec.last_reminder_stage = evalRes.milestone;
    sec.last_reminder_sent_at = nowIso;
    writeDb(db);
  }

  return {
    has_owner: true,
    renewal_due: evalRes.status !== 'active',
    renewal_status: evalRes.status,
    days_remaining: evalRes.daysRemaining,
  };
}

export const localAuthApi = {
  getActiveOwner(): { id: string; email: string } | null {
    const auth = readAuth();
    if (!auth || !auth.sessionActive || !isFixedAdminEmail(auth.email)) return null;
    localSyncRenewalReminders();
    return { id: LOCAL_OWNER_UID, email: FIXED_ADMIN_EMAIL };
  },

  async setupInitialPassword(password: string): Promise<{ ok: boolean; error?: string }> {
    const existing = readAuth();
    if (existing) {
      return { ok: false, error: 'Admin owner account has already been initialized.' };
    }
    const report = validatePasswordRules(password);
    if (!report.allValid) {
      return { ok: false, error: 'Password does not satisfy all 5 security requirements.' };
    }
    const salt = makeUuid();
    const passwordHash = await sha256Hex(`${salt}:${password}`);
    writeAuth({
      email: FIXED_ADMIN_EMAIL,
      salt,
      passwordHash,
      sessionActive: true,
    });

    const db = readDb();
    const now = new Date();
    const due = addSixCalendarMonths(now);
    db.admin_security_settings = {
      id: makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      password_changed_at: now.toISOString(),
      next_password_due_at: due.toISOString(),
      renewal_status: 'active',
      last_reminder_sent_at: null,
      last_reminder_stage: null,
      updated_at: now.toISOString(),
    };
    writeDb(db);
    return { ok: true };
  },

  async signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
    if (!isFixedAdminEmail(email)) {
      return { ok: false, error: `Only ${FIXED_ADMIN_EMAIL} is permitted to sign in.` };
    }
    const existing = readAuth();
    if (!existing) {
      return {
        ok: false,
        error: 'No initial password set yet. Open Initial Setup tab to create your Admin password.',
      };
    }
    const candidateHash = await sha256Hex(`${existing.salt}:${password}`);
    if (candidateHash !== existing.passwordHash) {
      return { ok: false, error: 'Invalid password.' };
    }
    writeAuth({ ...existing, sessionActive: true });
    localSyncRenewalReminders();
    return { ok: true };
  },

  async updatePassword(newPassword: string): Promise<{ ok: boolean; error?: string }> {
    const existing = readAuth();
    if (!existing) return { ok: false, error: 'Account not initialized.' };
    const report = validatePasswordRules(newPassword);
    if (!report.allValid) {
      return { ok: false, error: 'Password does not satisfy all 5 security requirements.' };
    }
    const salt = makeUuid();
    const passwordHash = await sha256Hex(`${salt}:${newPassword}`);
    writeAuth({ ...existing, salt, passwordHash, sessionActive: true });

    const db = readDb();
    const now = new Date();
    const due = addSixCalendarMonths(now);
    db.admin_security_settings = {
      id: db.admin_security_settings?.id || makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      password_changed_at: now.toISOString(),
      next_password_due_at: due.toISOString(),
      renewal_status: 'active',
      last_reminder_sent_at: null,
      last_reminder_stage: null,
      updated_at: now.toISOString(),
    };
    writeDb(db);
    return { ok: true };
  },

  signOut(): void {
    const existing = readAuth();
    if (existing) {
      writeAuth({ ...existing, sessionActive: false });
    }
  },
};

export const localPortfolioApi = {
  getPublicPortfolio(): PublicPortfolioData {
    const db = readDb();
    const publishedProfile = db.profiles.find((p) => p.is_published) ?? null;
    const activeNotDeleted = <T extends { is_published?: boolean; deleted_at?: string | null; display_order?: number }>(
      rows: T[]
    ) =>
      rows
        .filter((r) => r.is_published && !r.deleted_at)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

    return {
      profile: publishedProfile,
      categories: db.categories
        .filter((c) => c.is_active && c.is_published && !c.deleted_at)
        .sort((a, b) => a.display_order - b.display_order),
      experiences: activeNotDeleted(db.experiences),
      skills: db.skills
        .filter((s) => s.is_published && s.is_active !== false && !s.deleted_at)
        .sort((a, b) => a.display_order - b.display_order),
      education: activeNotDeleted(db.education),
      projects: activeNotDeleted(db.projects),
      certificates: activeNotDeleted(db.certificates),
      languages: activeNotDeleted(db.languages),
      customContents: activeNotDeleted(db.custom_contents),
      snapshots: activeNotDeleted(db.professional_snapshots),
      careerProfile: db.career_profiles[0] ?? null,
      resumeSettings: db.resume_settings.find((r) => r.is_published) ?? db.resume_settings[0] ?? null,
      siteSettings: db.site_settings[0] ?? null,
    };
  },

  fetchTable<T>(table: LocalTableName, orderColumn = 'display_order', ascending = true, includeTrashed = false): T[] {
    const db = readDb();
    const list = (db[table] as unknown as Record<string, unknown>[]) ?? [];
    const rows = [...list].filter((r) =>
      includeTrashed ? true : !r.deleted_at
    );
    rows.sort((a, b) => {
      const av = a[orderColumn];
      const bv = b[orderColumn];
      if (typeof av === 'number' && typeof bv === 'number') {
        return ascending ? av - bv : bv - av;
      }
      const as = String(av ?? '');
      const bs = String(bv ?? '');
      return ascending ? as.localeCompare(bs) : bs.localeCompare(as);
    });
    return rows as unknown as T[];
  },

  fetchTrashed<T>(table: LocalTableName): T[] {
    const db = readDb();
    return (db[table] as unknown as Record<string, unknown>[])
      .filter((r) => Boolean(r.deleted_at))
      .sort((a, b) => String(b.deleted_at ?? '').localeCompare(String(a.deleted_at ?? ''))) as unknown as T[];
  },

  insertRow<T extends object>(table: LocalTableName, payload: Partial<T>): T {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const row = {
      id: makeUuid(),
      user_id: LOCAL_OWNER_UID,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
      ...payload,
    } as unknown as T;
    (db[table] as unknown as T[]).push(row);
    writeDb(db);
    return row;
  },

  updateRow<T extends object>(
    table: LocalTableName,
    id: string,
    patch: Partial<T>
  ): T {
    const db = readDb();
    const list = db[table] as unknown as (T & { id: string })[];
    const idx = list.findIndex((r) => r.id === id);
    if (idx < 0) {
      throw new Error('Record not found.');
    }
    const updated = {
      ...list[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    writeDb(db);
    return updated;
  },

  softDeleteRow(table: LocalTableName, id: string): void {
    const db = readDb();
    const list = db[table] as unknown as { id: string; deleted_at?: string | null; is_published?: boolean }[];
    const idx = list.findIndex((r) => r.id === id);
    if (idx >= 0) {
      list[idx].deleted_at = new Date().toISOString();
      if ('is_published' in list[idx]) {
        list[idx].is_published = false;
      }
      writeDb(db);
    }
  },

  restoreRow(table: LocalTableName, id: string): void {
    const db = readDb();
    const list = db[table] as unknown as { id: string; deleted_at?: string | null }[];
    const idx = list.findIndex((r) => r.id === id);
    if (idx >= 0) {
      list[idx].deleted_at = null;
      writeDb(db);
    }
  },

  permanentDeleteRow(table: LocalTableName, id: string): void {
    const db = readDb();
    const list = db[table] as unknown as { id: string }[];
    (db[table] as unknown as { id: string }[]) = list.filter((r) => r.id !== id);
    writeDb(db);
  },

  submitContactSubmission(payload: {
    sender_name: string;
    sender_email: string;
    subject: string;
    message: string;
  }): { id: string } {
    const db = readDb();
    const nowIso = new Date().toISOString();

    // Rate-limit check matching PostgreSQL trigger
    const fifteenMinsAgo = Date.now() - 15 * 60_000;
    const recentSameEmail = db.contact_submissions.filter(
      (s) =>
        s.sender_email.toLowerCase() === payload.sender_email.trim().toLowerCase() &&
        new Date(s.submitted_at).getTime() > fifteenMinsAgo
    );
    if (recentSameEmail.length >= 5) {
      throw new Error(
        'Too many enquiries submitted recently from this email. Please wait a few minutes.'
      );
    }

    const id = makeUuid();
    const sub: ContactSubmission = {
      id,
      owner_user_id: LOCAL_OWNER_UID,
      sender_name: payload.sender_name.trim(),
      sender_email: payload.sender_email.trim(),
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      submitted_at: nowIso,
      read_status: 'unread',
      reply_status: 'pending',
      admin_notes: '',
    };
    db.contact_submissions.unshift(sub);

    db.notifications.unshift({
      id: makeUuid(),
      user_id: LOCAL_OWNER_UID,
      title: 'New Contact Message Received!',
      message: `Sender: ${sub.sender_name} | Email: ${sub.sender_email} | Subject: ${sub.subject} | Message: ${sub.message.slice(0, 180)} | Received: ${new Date(nowIso).toLocaleString()}`,
      notification_type: 'info',
      category: 'contact',
      is_read: false,
      related_submission_id: id,
      created_at: nowIso,
    });

    writeDb(db);
    return { id };
  },

  trackVisitorEvent(event: Omit<VisitorEvent, 'id' | 'visited_at'>): void {
    const db = readDb();
    db.visitor_events.unshift({
      id: makeUuid(),
      ...event,
      visited_at: new Date().toISOString(),
    });
    if (db.visitor_events.length > 500) {
      db.visitor_events = db.visitor_events.slice(0, 500);
    }
    writeDb(db);
  },

  getSecuritySettings(): AdminSecuritySettings | null {
    return readDb().admin_security_settings;
  },

  getNotificationPrefs(): NotificationPreferences {
    return readDb().notification_preferences;
  },

  saveNotificationPrefs(prefs: Omit<NotificationPreferences, 'updated_at'>): NotificationPreferences {
    const db = readDb();
    const saved: NotificationPreferences = {
      ...prefs,
      updated_at: new Date().toISOString(),
    };
    db.notification_preferences = saved;
    writeDb(db);
    return saved;
  },

  reassignCategory(fromId: string, toId: string): void {
    const db = readDb();
    const tables = [
      'experiences',
      'skills',
      'education',
      'projects',
      'certificates',
      'custom_contents',
    ] as const;
    for (const tbl of tables) {
      db[tbl].forEach((row) => {
        if (row.category_id === fromId) {
          row.category_id = toId;
        }
      });
    }
    writeDb(db);
  },

  exportBackup(): LocalDatabaseBackup {
    return buildLocalDatabaseBackup(readDb());
  },

  getVisitorRetentionStatus(): VisitorRetentionStatusSummary {
    const db = readDb();
    const now = new Date();
    const settings: VisitorRetentionSettings = db.visitor_retention_settings ?? {
      id: makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      retention_days: 30,
      auto_cleanup_enabled: true,
      last_cleanup_at: null,
      last_cleanup_deleted_count: 0,
      last_cleanup_type: null,
      updated_at: now.toISOString(),
    };
    const nextRun = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 2, 15, 0));
    if (nextRun.getTime() <= now.getTime()) {
      nextRun.setUTCDate(nextRun.getUTCDate() + 1);
    }
    return {
      settings,
      logs: (db.visitor_cleanup_logs ?? []).slice(0, 15),
      cron_scheduled: true,
      cron_expression: '15 2 * * *',
      next_scheduled_run_at: settings.auto_cleanup_enabled ? nextRun.toISOString() : null,
    };
  },

  updateVisitorRetentionSettings(
    retentionDays: number,
    autoCleanupEnabled: boolean
  ): VisitorRetentionSettings {
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      throw new Error('Retention period must be between 1 and 3650 days.');
    }
    const db = readDb();
    const current = db.visitor_retention_settings;
    const saved: VisitorRetentionSettings = {
      id: current?.id || makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      retention_days: retentionDays,
      auto_cleanup_enabled: autoCleanupEnabled,
      last_cleanup_at: current?.last_cleanup_at ?? null,
      last_cleanup_deleted_count: current?.last_cleanup_deleted_count ?? 0,
      last_cleanup_type: current?.last_cleanup_type ?? null,
      updated_at: new Date().toISOString(),
    };
    db.visitor_retention_settings = saved;
    writeDb(db);
    return saved;
  },

  previewVisitorCleanup(
    mode: VisitorCleanupMode,
    days?: number,
    beforeDateIso?: string
  ): number {
    const db = readDb();
    const { cutoffMs } = resolveVisitorCleanupCutoff(mode, days, beforeDateIso);
    if (mode === 'delete_all') {
      return db.visitor_events.length;
    }
    return db.visitor_events.filter((ev) => new Date(ev.visited_at).getTime() < (cutoffMs ?? 0)).length;
  },

  executeVisitorCleanup(
    mode: VisitorCleanupMode,
    days?: number,
    beforeDateIso?: string
  ): VisitorCleanupExecutionResult {
    const db = readDb();
    const { cutoffIso, cutoffMs, criteriaDescription, appliedDays } = resolveVisitorCleanupCutoff(
      mode,
      days,
      beforeDateIso
    );
    const beforeCount = db.visitor_events.length;
    db.visitor_events =
      mode === 'delete_all'
        ? db.visitor_events.filter((ev) => !ev.id)
        : db.visitor_events.filter((ev) => new Date(ev.visited_at).getTime() >= (cutoffMs ?? 0));
    const deletedCount = beforeCount - db.visitor_events.length;
    const nowIso = new Date().toISOString();

    const logEntry: VisitorCleanupLog = {
      id: makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      execution_type: mode,
      deleted_count: deletedCount,
      retention_days_applied: appliedDays,
      cutoff_timestamp: cutoffIso,
      criteria_description: criteriaDescription,
      executed_at: nowIso,
    };
    db.visitor_cleanup_logs = [logEntry, ...(db.visitor_cleanup_logs ?? [])].slice(0, 50);

    const prev = this.getVisitorRetentionStatus().settings;
    db.visitor_retention_settings = {
      ...prev,
      last_cleanup_at: nowIso,
      last_cleanup_deleted_count: deletedCount,
      last_cleanup_type: mode,
      updated_at: nowIso,
    };
    writeDb(db);
    return {
      deleted_count: deletedCount,
      execution_type: mode,
      criteria_description: criteriaDescription,
      executed_at: nowIso,
    };
  },

  runScheduledRetentionCleanup(): { skipped: boolean; error?: boolean; reason?: string; deleted_count: number; retention_days: number } {
    const db = readDb();
    if (!db.visitor_retention_settings) {
      return {
        skipped: true,
        error: true,
        reason: 'Visitor retention configuration missing. Cleanup aborted.',
        deleted_count: 0,
        retention_days: 0,
      };
    }
    const status = this.getVisitorRetentionStatus();
    if (!status.settings.auto_cleanup_enabled) {
      return { skipped: true, deleted_count: 0, retention_days: status.settings.retention_days };
    }
    const cutoffMs = Date.now() - status.settings.retention_days * 86_400_000;
    const cutoffIso = new Date(cutoffMs).toISOString();
    const beforeCount = db.visitor_events.length;
    db.visitor_events = db.visitor_events.filter(
      (ev) => new Date(ev.visited_at).getTime() >= cutoffMs
    );
    const deletedCount = beforeCount - db.visitor_events.length;
    const nowIso = new Date().toISOString();

    const logEntry: VisitorCleanupLog = {
      id: makeUuid(),
      owner_user_id: LOCAL_OWNER_UID,
      execution_type: 'scheduled',
      deleted_count: deletedCount,
      retention_days_applied: status.settings.retention_days,
      cutoff_timestamp: cutoffIso,
      criteria_description: `Automatic scheduled cleanup older than ${status.settings.retention_days} day(s)`,
      executed_at: nowIso,
    };
    db.visitor_cleanup_logs = [logEntry, ...(db.visitor_cleanup_logs ?? [])].slice(0, 50);
    db.visitor_retention_settings = {
      ...status.settings,
      last_cleanup_at: nowIso,
      last_cleanup_deleted_count: deletedCount,
      last_cleanup_type: 'scheduled',
      updated_at: nowIso,
    };
    writeDb(db);
    return {
      skipped: false,
      deleted_count: deletedCount,
      retention_days: status.settings.retention_days,
    };
  },
};

function resolveVisitorCleanupCutoff(
  mode: VisitorCleanupMode,
  days?: number,
  beforeDateIso?: string
): {
  cutoffIso: string | null;
  cutoffMs: number | null;
  criteriaDescription: string;
  appliedDays: number | null;
} {
  if (mode === 'custom_days') {
    if (!days || !Number.isInteger(days) || days < 1 || days > 3650) {
      throw new Error('Please provide a valid number of days (1 to 3650).');
    }
    const cutoffMs = Date.now() - days * 86_400_000;
    const cutoffIso = new Date(cutoffMs).toISOString();
    return {
      cutoffIso,
      cutoffMs,
      criteriaDescription: `Deleted visitor records older than ${days} day(s)`,
      appliedDays: days,
    };
  }
  if (mode === 'custom_date') {
    if (!beforeDateIso) {
      throw new Error('Please select a valid cutoff date.');
    }
    const cutoffMs = new Date(beforeDateIso).getTime();
    if (Number.isNaN(cutoffMs)) {
      throw new Error('Invalid cutoff date.');
    }
    const cutoffIso = new Date(cutoffMs).toISOString();
    return {
      cutoffIso,
      cutoffMs,
      criteriaDescription: `Deleted visitor records recorded before ${new Date(cutoffMs).toLocaleDateString()}`,
      appliedDays: null,
    };
  }
  return {
    cutoffIso: null,
    cutoffMs: null,
    criteriaDescription: 'Deleted all visitor analytics records',
    appliedDays: null,
  };
}
