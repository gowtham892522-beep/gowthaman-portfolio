import type { LocalDbSchema } from './localPortfolioDb';

export interface LocalDatabaseBackup {
  version: 1;
  exported_at: string;
  source: 'gowthaman_local_cms_db_v1';
  counts: Record<string, number>;
  data: LocalDbSchema;
}

const UUID_V4_LIKE_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Preserves existing RFC 4122 UUIDs and deterministically converts legacy seed/local
 * string IDs (e.g. "seed-profile") into stable PostgreSQL UUIDs so repeated imports
 * never create duplicate records and foreign keys remain intact.
 */
export function toDeterministicUuid(rawId: string): string {
  const trimmed = String(rawId || '').trim();
  if (UUID_V4_LIKE_REGEX.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  let h1 = 2166136261;
  let h2 = 3735928559;
  let h3 = 2654435761;
  let h4 = 1597334677;
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (code + i), 2246822519) >>> 0;
    h3 = Math.imul(h3 ^ (code * 31), 3266489917) >>> 0;
    h4 = Math.imul(h4 ^ (code + 97), 668265263) >>> 0;
  }

  const hex =
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function buildLocalDatabaseBackup(db: LocalDbSchema): LocalDatabaseBackup {
  return {
    version: 1,
    exported_at: new Date().toISOString(),
    source: 'gowthaman_local_cms_db_v1',
    counts: {
      profiles: db.profiles.length,
      categories: db.categories.length,
      experiences: db.experiences.length,
      skills: db.skills.length,
      education: db.education.length,
      projects: db.projects.length,
      certificates: db.certificates.length,
      languages: db.languages.length,
      custom_contents: db.custom_contents.length,
      professional_snapshots: db.professional_snapshots.length,
      career_profiles: db.career_profiles.length,
      resume_settings: db.resume_settings.length,
      site_settings: db.site_settings.length,
      contact_submissions: db.contact_submissions.length,
      visitor_events: db.visitor_events.length,
      notifications: db.notifications.length,
      activity_logs: db.activity_logs.length,
    },
    data: db,
  };
}

export function sanitizeRowForPostgres(
  row: Record<string, unknown>,
  options: {
    ownerField?: 'user_id' | 'owner_user_id' | 'none';
    ownerUserId: string;
    categoryIdMap?: Map<string, string>;
    remapRelatedSubmissionMap?: Map<string, string>;
  }
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...row };

  if (typeof copy.id === 'string' && copy.id.trim()) {
    copy.id = toDeterministicUuid(copy.id);
  }

  if (options.ownerField === 'user_id') {
    copy.user_id = options.ownerUserId;
  } else if (options.ownerField === 'owner_user_id') {
    copy.owner_user_id = options.ownerUserId;
  }

  if (options.categoryIdMap && typeof copy.category_id === 'string' && copy.category_id.trim()) {
    const originalCat = copy.category_id;
    copy.category_id =
      options.categoryIdMap.get(originalCat) ??
      options.categoryIdMap.get(toDeterministicUuid(originalCat)) ??
      toDeterministicUuid(originalCat);
  } else if (copy.category_id === '') {
    copy.category_id = null;
  }

  if (
    options.remapRelatedSubmissionMap &&
    typeof copy.related_submission_id === 'string' &&
    copy.related_submission_id.trim()
  ) {
    copy.related_submission_id =
      options.remapRelatedSubmissionMap.get(copy.related_submission_id) ??
      toDeterministicUuid(copy.related_submission_id);
  } else if (copy.related_submission_id === '') {
    copy.related_submission_id = null;
  }

  // Convert empty string timestamps/dates to omitted or null so PostgreSQL rejects nothing
  for (const tsKey of ['created_at', 'updated_at']) {
    if (copy[tsKey] === '') {
      delete copy[tsKey];
    }
  }
  for (const nullableDateKey of [
    'end_date',
    'issue_date',
    'completion_date',
    'deleted_at',
    'start_date',
  ]) {
    if (copy[nullableDateKey] === '') {
      copy[nullableDateKey] = null;
    }
  }

  return copy;
}

export function parseBackupJson(rawText: string): LocalDatabaseBackup {
  const parsed = JSON.parse(rawText) as Partial<LocalDatabaseBackup>;
  if (!parsed || parsed.version !== 1 || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Invalid portfolio backup file format. Expected version 1 JSON backup.');
  }
  return parsed as LocalDatabaseBackup;
}
