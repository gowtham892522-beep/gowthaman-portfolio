import { localPortfolioApi, localSyncRenewalReminders, type LocalTableName } from '../lib/localPortfolioDb';
import {
  sanitizeRowForPostgres,
  toDeterministicUuid,
  type LocalDatabaseBackup,
} from '../lib/migrationBackup';
import {
  isLocalDbModeAllowed,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import {
  mapSupabaseError,
  validateDocumentFile,
  validateImageFile,
  validatePdfFile,
} from '../lib/validation';
import {
  detectBrowserCategory,
  detectDeviceCategory,
  getOrCreateAnonymousVisitorId,
  getReferralSource,
} from '../lib/visitorAnalytics';
import type {
  ActivityLog,
  AdminSecuritySettings,
  CategoryUsageSummary,
  ContactSubmission,
  DashboardStats,
  NotificationPreferences,
  Profile,
  PublicPortfolioData,
  VisitorCleanupExecutionResult,
  VisitorCleanupMode,
  VisitorEvent,
  VisitorRetentionSettings,
  VisitorRetentionStatusSummary,
} from '../types/portfolio';

export type TrashableTable =
  | 'experiences'
  | 'skills'
  | 'education'
  | 'projects'
  | 'certificates'
  | 'categories'
  | 'languages'
  | 'custom_contents'
  | 'professional_snapshots';

function resolveDataBackend(): 'local' | 'supabase' {
  if (isSupabaseConfigured) return 'supabase';
  if (isLocalDbModeAllowed) return 'local';
  throw new Error(
    'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are missing in production.'
  );
}

export async function logActivity(
  userId: string,
  action: string,
  entityType: string,
  description: string,
  entityId?: string | null
): Promise<void> {
  if (!userId) return;
  if (isLocalDbModeAllowed) {
    localPortfolioApi.insertRow('activity_logs', {
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      description,
    });
    return;
  }
  if (!isSupabaseConfigured) return;
  await supabase.from('activity_logs').insert({
    user_id: userId,
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    description,
  });
}

// ============================================================================
// Storage Helpers (Supabase Storage or validated Local DataURL in local mode)
// ============================================================================
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Upload failed. Please try again.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadStorageFile(
  bucket: 'avatars' | 'certificates' | 'resumes' | 'project-images' | 'documents',
  userId: string,
  file: File,
  kind: 'pdf' | 'image' | 'document'
): Promise<{ publicUrl: string; path: string }> {
  const validation =
    kind === 'pdf'
      ? validatePdfFile(file)
      : kind === 'image'
        ? validateImageFile(file)
        : validateDocumentFile(file);

  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid file format.');
  }

  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${userId}/${Date.now()}-${sanitizedName}`;

  if (resolveDataBackend() === 'local') {
    const dataUrl = await readFileAsDataUrl(file);
    return { publicUrl: dataUrl, path: filePath };
  }

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    });

  if (uploadError) {
    throw new Error(mapSupabaseError(uploadError) || 'Upload failed. Please try again.');
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { publicUrl: data.publicUrl, path: filePath };
}

export async function deleteStorageFile(
  bucket: 'avatars' | 'certificates' | 'resumes' | 'project-images' | 'documents',
  path: string | null | undefined
): Promise<void> {
  if (!isSupabaseConfigured || !path) return;
  await supabase.storage.from(bucket).remove([path]);
}

export async function deleteStorageFileIfUnused(
  bucket: 'avatars' | 'certificates' | 'resumes' | 'project-images' | 'documents',
  table: 'certificates' | 'projects',
  column: 'pdf_path' | 'thumbnail_path' | 'image_path',
  path: string | null | undefined,
  excludingRecordId: string
): Promise<void> {
  if (!isSupabaseConfigured || !path) return;
  const { count } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq(column, path)
    .neq('id', excludingRecordId);

  if ((count ?? 0) === 0) {
    await deleteStorageFile(bucket, path);
  }
}

// ============================================================================
// Public Portfolio Fetch (Strictly Published & Non-Deleted Data)
// ============================================================================
export async function fetchPublicPortfolio(): Promise<PublicPortfolioData> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.getPublicPortfolio();
  }

  const [
    profileRes,
    categoriesRes,
    experiencesRes,
    skillsRes,
    educationRes,
    projectsRes,
    certificatesRes,
    languagesRes,
    customRes,
    snapshotsRes,
    careerRes,
    resumeRes,
    siteRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('is_published', true).limit(1).maybeSingle(),
    supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('experiences')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true })
      .order('start_date', { ascending: false }),
    supabase
      .from('skills')
      .select('*')
      .eq('is_published', true)
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('education')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true })
      .order('start_year', { ascending: false }),
    supabase
      .from('projects')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('certificates')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('languages')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('custom_contents')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase
      .from('professional_snapshots')
      .select('*')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('display_order', { ascending: true }),
    supabase.from('career_profiles').select('*').limit(1).maybeSingle(),
    supabase.from('resume_settings').select('*').eq('is_published', true).limit(1).maybeSingle(),
    supabase.from('site_settings').select('*').limit(1).maybeSingle(),
  ]);

  return {
    profile: (profileRes.data as Profile | null) ?? null,
    categories: (categoriesRes.data as PublicPortfolioData['categories']) ?? [],
    experiences: (experiencesRes.data as PublicPortfolioData['experiences']) ?? [],
    skills: (skillsRes.data as PublicPortfolioData['skills']) ?? [],
    education: (educationRes.data as PublicPortfolioData['education']) ?? [],
    projects: (projectsRes.data as PublicPortfolioData['projects']) ?? [],
    certificates: (certificatesRes.data as PublicPortfolioData['certificates']) ?? [],
    languages: (languagesRes.data as PublicPortfolioData['languages']) ?? [],
    customContents: (customRes.data as PublicPortfolioData['customContents']) ?? [],
    snapshots: (snapshotsRes.data as PublicPortfolioData['snapshots']) ?? [],
    careerProfile: (careerRes.data as PublicPortfolioData['careerProfile']) ?? null,
    resumeSettings: (resumeRes.data as PublicPortfolioData['resumeSettings']) ?? null,
    siteSettings: (siteRes.data as PublicPortfolioData['siteSettings']) ?? null,
  };
}

export async function submitContactMessage(payload: {
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  owner_user_id?: string | null;
}): Promise<{ id?: string; emailSent?: boolean }> {
  if (resolveDataBackend() === 'local') {
    const res = localPortfolioApi.submitContactSubmission(payload);
    return { id: res.id, emailSent: false };
  }

  const submittedAt = new Date().toISOString();
  // Use minimal return (no .select()) because anon visitors only hold INSERT
  // privilege on contact_submissions without SELECT/RETURNING access.
  const { error } = await supabase
    .from('contact_submissions')
    .insert({
      sender_name: payload.sender_name.trim(),
      sender_email: payload.sender_email.trim(),
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      owner_user_id: payload.owner_user_id ?? null,
      submitted_at: submittedAt,
      read_status: 'unread',
      reply_status: 'pending',
    });

  if (error) {
    throw new Error(mapSupabaseError(error));
  }

  let emailSent = false;
  try {
    const { data: fnData } = await supabase.functions.invoke('notify-contact-email', {
      body: {
        sender_name: payload.sender_name.trim(),
        sender_email: payload.sender_email.trim(),
        subject: payload.subject.trim(),
        message: payload.message.trim(),
        submitted_at: submittedAt,
      },
    });
    emailSent = Boolean(fnData?.sent);
  } catch {
    emailSent = false;
  }

  return { emailSent };
}

export async function trackVisitorEvent(
  pagePath: string,
  sectionName: string
): Promise<void> {
  const eventPayload = {
    anonymous_visitor_id: getOrCreateAnonymousVisitorId(),
    page_path: pagePath || '/',
    section_name: sectionName || 'Home',
    device_category: detectDeviceCategory(),
    browser_category: detectBrowserCategory(),
    referral_source: getReferralSource(),
  };

  if (isLocalDbModeAllowed) {
    localPortfolioApi.trackVisitorEvent(eventPayload);
    return;
  }
  if (!isSupabaseConfigured) return;

  try {
    await supabase.from('visitor_events').insert(eventPayload);
  } catch {
    // Non-blocking privacy-conscious analytics
  }
}

// ============================================================================
// Admin Dashboard Data & Statistics
// ============================================================================
export async function fetchAdminDashboardStats(userId: string): Promise<{
  stats: DashboardStats;
  activities: ActivityLog[];
}> {
  if (resolveDataBackend() === 'local') {
    const certs = localPortfolioApi.fetchTable<{ is_published: boolean }>('certificates');
    const exps = localPortfolioApi.fetchTable<{ is_published: boolean }>('experiences');
    const projs = localPortfolioApi.fetchTable<{ is_published: boolean }>('projects');
    const skills = localPortfolioApi.fetchTable<{ is_published: boolean }>('skills');
    const edus = localPortfolioApi.fetchTable<{ is_published: boolean }>('education');
    const cats = localPortfolioApi.fetchTable<{ is_published: boolean }>('categories');
    const customs = localPortfolioApi.fetchTable<{ is_published: boolean }>('custom_contents');
    const langs = localPortfolioApi.fetchTable<{ is_published: boolean }>('languages');
    const snaps = localPortfolioApi.fetchTable<{ is_published: boolean }>('professional_snapshots');
    const notifs = localPortfolioApi.fetchTable<{ is_read: boolean }>('notifications', 'created_at', false);
    const msgs = localPortfolioApi.fetchTable<{ read_status: string }>('contact_submissions', 'submitted_at', false);
    const visits = localPortfolioApi.fetchTable<{ visited_at: string }>('visitor_events', 'visited_at', false);
    const acts = localPortfolioApi.fetchTable<ActivityLog>('activity_logs', 'created_at', false).slice(0, 15);

    const all = [...certs, ...exps, ...projs, ...skills, ...edus, ...customs, ...langs, ...snaps];
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayIso = startOfToday.toISOString();

    return {
      stats: {
        publishedCertificates: certs.filter((c) => c.is_published).length,
        totalExperiences: exps.length,
        totalProjects: projs.length,
        totalSkills: skills.length,
        totalEducation: edus.length,
        totalCategories: cats.length,
        publishedContent: all.filter((r) => r.is_published).length,
        draftContent: all.filter((r) => !r.is_published).length,
        unreadNotifications: notifs.filter((n) => !n.is_read).length,
        unreadMessages: msgs.filter((m) => m.read_status === 'unread').length,
        totalContactEnquiries: msgs.length,
        totalVisits: visits.length,
        todayVisits: visits.filter((v) => v.visited_at >= todayIso).length,
      },
      activities: acts,
    };
  }

  const [
    certsRes,
    expsRes,
    projsRes,
    skillsRes,
    eduRes,
    catsRes,
    customRes,
    langsRes,
    snapsRes,
    notifRes,
    msgRes,
    visitsRes,
    actRes,
  ] = await Promise.all([
    supabase.from('certificates').select('id, is_published').is('deleted_at', null),
    supabase.from('experiences').select('id, is_published').is('deleted_at', null),
    supabase.from('projects').select('id, is_published').is('deleted_at', null),
    supabase.from('skills').select('id, is_published').is('deleted_at', null),
    supabase.from('education').select('id, is_published').is('deleted_at', null),
    supabase.from('categories').select('id, is_published').is('deleted_at', null),
    supabase.from('custom_contents').select('id, is_published').is('deleted_at', null),
    supabase.from('languages').select('id, is_published').is('deleted_at', null),
    supabase.from('professional_snapshots').select('id, is_published').is('deleted_at', null),
    supabase.from('notifications').select('id').eq('user_id', userId).eq('is_read', false),
    supabase.from('contact_submissions').select('id, read_status'),
    supabase.from('visitor_events').select('id, visited_at'),
    supabase
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(15),
  ]);

  const allContentRows = [
    ...(certsRes.data ?? []),
    ...(expsRes.data ?? []),
    ...(projsRes.data ?? []),
    ...(skillsRes.data ?? []),
    ...(eduRes.data ?? []),
    ...(customRes.data ?? []),
    ...(langsRes.data ?? []),
    ...(snapsRes.data ?? []),
  ];

  const publishedContent = allContentRows.filter((r) => r.is_published).length;
  const draftContent = allContentRows.filter((r) => !r.is_published).length;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayIso = startOfToday.toISOString();
  const visitRows = visitsRes.data ?? [];
  const todayVisits = visitRows.filter((v) => v.visited_at >= todayIso).length;
  const submissionRows = msgRes.data ?? [];

  return {
    stats: {
      publishedCertificates: (certsRes.data ?? []).filter((c) => c.is_published).length,
      totalExperiences: (expsRes.data ?? []).length,
      totalProjects: (projsRes.data ?? []).length,
      totalSkills: (skillsRes.data ?? []).length,
      totalEducation: (eduRes.data ?? []).length,
      totalCategories: (catsRes.data ?? []).length,
      publishedContent,
      draftContent,
      unreadNotifications: (notifRes.data ?? []).length,
      unreadMessages: submissionRows.filter((m) => m.read_status === 'unread').length,
      totalContactEnquiries: submissionRows.length,
      totalVisits: visitRows.length,
      todayVisits,
    },
    activities: (actRes.data as ActivityLog[]) ?? [],
  };
}

// ============================================================================
// Category Usage Protection & Reassignment
// ============================================================================
export async function checkCategoryUsage(categoryId: string): Promise<CategoryUsageSummary> {
  if (resolveDataBackend() === 'local') {
    const exps = localPortfolioApi.fetchTable<{ category_id?: string | null }>('experiences');
    const skls = localPortfolioApi.fetchTable<{ category_id?: string | null }>('skills');
    const edus = localPortfolioApi.fetchTable<{ category_id?: string | null }>('education');
    const prjs = localPortfolioApi.fetchTable<{ category_id?: string | null }>('projects');
    const crts = localPortfolioApi.fetchTable<{ category_id?: string | null }>('certificates');
    const csts = localPortfolioApi.fetchTable<{ category_id?: string | null }>('custom_contents');

    const summary: CategoryUsageSummary = {
      experiences: exps.filter((r) => r.category_id === categoryId).length,
      skills: skls.filter((r) => r.category_id === categoryId).length,
      education: edus.filter((r) => r.category_id === categoryId).length,
      projects: prjs.filter((r) => r.category_id === categoryId).length,
      certificates: crts.filter((r) => r.category_id === categoryId).length,
      custom_contents: csts.filter((r) => r.category_id === categoryId).length,
      total: 0,
    };
    summary.total =
      summary.experiences +
      summary.skills +
      summary.education +
      summary.projects +
      summary.certificates +
      summary.custom_contents;
    return summary;
  }

  const [exp, skl, edu, prj, crt, cst] = await Promise.all([
    supabase.from('experiences').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
    supabase.from('skills').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
    supabase.from('education').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
    supabase.from('projects').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
    supabase.from('custom_contents').select('id', { count: 'exact', head: true }).eq('category_id', categoryId).is('deleted_at', null),
  ]);

  const summary: CategoryUsageSummary = {
    experiences: exp.count ?? 0,
    skills: skl.count ?? 0,
    education: edu.count ?? 0,
    projects: prj.count ?? 0,
    certificates: crt.count ?? 0,
    custom_contents: cst.count ?? 0,
    total: 0,
  };
  summary.total =
    summary.experiences +
    summary.skills +
    summary.education +
    summary.projects +
    summary.certificates +
    summary.custom_contents;

  return summary;
}

export async function reassignCategoryRecords(
  fromCategoryId: string,
  toCategoryId: string
): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.reassignCategory(fromCategoryId, toCategoryId);
    return;
  }
  const tables = ['experiences', 'skills', 'education', 'projects', 'certificates', 'custom_contents'] as const;
  for (const tbl of tables) {
    const { error } = await supabase
      .from(tbl)
      .update({ category_id: toCategoryId })
      .eq('category_id', fromCategoryId);
    if (error) {
      throw new Error(mapSupabaseError(error));
    }
  }
}

// ============================================================================
// Unified Admin CRUD, Soft Delete & Trash Recovery Helpers
// ============================================================================
const TABLES_WITH_SOFT_DELETE = new Set<string>([
  'experiences',
  'skills',
  'education',
  'projects',
  'certificates',
  'categories',
  'languages',
  'custom_contents',
  'professional_snapshots',
]);

export async function adminFetchTable<T>(
  table: LocalTableName,
  orderColumn = 'display_order',
  ascending = true
): Promise<T[]> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.fetchTable<T>(table, orderColumn, ascending, false);
  }
  let query = supabase.from(table).select('*');
  if (TABLES_WITH_SOFT_DELETE.has(table)) {
    query = query.is('deleted_at', null);
  }
  const { data, error } = await query.order(orderColumn, { ascending });
  if (error) {
    throw new Error(mapSupabaseError(error));
  }
  return (data as T[]) ?? [];
}

export async function adminFetchTrashedTable<T>(table: TrashableTable): Promise<T[]> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.fetchTrashed<T>(table);
  }
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });
  if (error) throw new Error(mapSupabaseError(error));
  return (data as T[]) ?? [];
}

export async function adminInsertRow<T extends object>(
  table: LocalTableName,
  payload: Partial<T>
): Promise<T> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.insertRow<T>(table, payload);
  }
  const { data, error } = await supabase
    .from(table)
    .insert(payload as Record<string, unknown>)
    .select()
    .single();
  if (error) throw new Error(mapSupabaseError(error));
  return data as T;
}

export async function adminUpdateRow<T extends object>(
  table: LocalTableName,
  id: string,
  patch: Partial<T>
): Promise<T> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.updateRow<T>(table, id, patch);
  }
  const { data, error } = await supabase
    .from(table)
    .update(patch as Record<string, unknown>)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(mapSupabaseError(error));
  return data as T;
}

export async function adminSoftDeleteRow(table: TrashableTable, id: string): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.softDeleteRow(table, id);
    return;
  }
  const { error } = await supabase
    .from(table)
    .update({ deleted_at: new Date().toISOString(), is_published: false })
    .eq('id', id);
  if (error) throw new Error(mapSupabaseError(error));
}

export async function adminRestoreRow(table: TrashableTable, id: string): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.restoreRow(table, id);
    return;
  }
  const { error } = await supabase.from(table).update({ deleted_at: null }).eq('id', id);
  if (error) throw new Error(mapSupabaseError(error));
}

export async function adminPermanentDeleteRow(table: LocalTableName, id: string): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.permanentDeleteRow(table, id);
    return;
  }
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new Error(mapSupabaseError(error));
}

export async function adminUpsertProfile(
  payload: Partial<Profile> & { user_id: string }
): Promise<Profile> {
  if (resolveDataBackend() === 'local') {
    if (payload.id) {
      return localPortfolioApi.updateRow<Profile>('profiles', payload.id, payload);
    }
    return localPortfolioApi.insertRow<Profile>('profiles', payload);
  }
  if (payload.id) {
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...payload, user_id: payload.user_id })
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw new Error(mapSupabaseError(error));
    return data as Profile;
  }
  const { data, error } = await supabase.from('profiles').insert(payload).select().single();
  if (error) throw new Error(mapSupabaseError(error));
  return data as Profile;
}

export async function adminFetchMessages(): Promise<ContactSubmission[]> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.fetchTable<ContactSubmission>('contact_submissions', 'submitted_at', false);
  }
  const { data, error } = await supabase
    .from('contact_submissions')
    .select('*')
    .order('submitted_at', { ascending: false });
  if (error) throw new Error(mapSupabaseError(error));
  return (data as ContactSubmission[]) ?? [];
}

export async function adminUpdateContactSubmission(
  id: string,
  patch: Partial<Pick<ContactSubmission, 'read_status' | 'reply_status' | 'admin_notes'>>
): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.updateRow('contact_submissions', id, patch);
    return;
  }
  const { error } = await supabase.from('contact_submissions').update(patch).eq('id', id);
  if (error) throw new Error(mapSupabaseError(error));
}

export async function adminMarkMessageRead(id: string, isRead: boolean): Promise<void> {
  await adminUpdateContactSubmission(id, { read_status: isRead ? 'read' : 'unread' });
}

export async function adminDeleteMessage(id: string): Promise<void> {
  if (resolveDataBackend() === 'local') {
    localPortfolioApi.permanentDeleteRow('contact_submissions', id);
    return;
  }
  const { error } = await supabase.from('contact_submissions').delete().eq('id', id);
  if (error) throw new Error(mapSupabaseError(error));
}

export async function adminFetchVisitorEvents(): Promise<VisitorEvent[]> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.fetchTable<VisitorEvent>('visitor_events', 'visited_at', false);
  }
  const { data, error } = await supabase
    .from('visitor_events')
    .select('*')
    .order('visited_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(mapSupabaseError(error));
  return (data as VisitorEvent[]) ?? [];
}

export async function adminFetchVisitorRetentionStatus(): Promise<VisitorRetentionStatusSummary> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.getVisitorRetentionStatus();
  }
  const { data, error } = await supabase.rpc('admin_get_visitor_retention_status');
  if (error) throw new Error(mapSupabaseError(error));
  if (!data) throw new Error('Database operation failed.');
  return data as VisitorRetentionStatusSummary;
}

export async function adminUpdateVisitorRetention(
  retentionDays: number,
  autoCleanupEnabled: boolean
): Promise<VisitorRetentionSettings> {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    throw new Error('Retention period must be between 1 and 3650 days.');
  }
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.updateVisitorRetentionSettings(retentionDays, autoCleanupEnabled);
  }
  const { data, error } = await supabase.rpc('admin_update_visitor_retention', {
    p_retention_days: retentionDays,
    p_auto_cleanup_enabled: autoCleanupEnabled,
  });
  if (error) throw new Error(mapSupabaseError(error));
  if (!data) throw new Error('Database operation failed.');
  return data as VisitorRetentionSettings;
}

export async function adminPreviewVisitorCleanup(
  mode: VisitorCleanupMode,
  days?: number,
  beforeDateIso?: string
): Promise<number> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.previewVisitorCleanup(mode, days, beforeDateIso);
  }
  const { data, error } = await supabase.rpc('admin_preview_visitor_cleanup', {
    p_mode: mode,
    p_days: mode === 'custom_days' ? days ?? null : null,
    p_before_date: mode === 'custom_date' ? beforeDateIso ?? null : null,
  });
  if (error) throw new Error(mapSupabaseError(error));
  return Number(data ?? 0);
}

export async function adminExecuteVisitorCleanup(
  mode: VisitorCleanupMode,
  days?: number,
  beforeDateIso?: string
): Promise<VisitorCleanupExecutionResult> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.executeVisitorCleanup(mode, days, beforeDateIso);
  }
  const { data, error } = await supabase.rpc('admin_execute_visitor_cleanup', {
    p_mode: mode,
    p_days: mode === 'custom_days' ? days ?? null : null,
    p_before_date: mode === 'custom_date' ? beforeDateIso ?? null : null,
  });
  if (error) throw new Error(mapSupabaseError(error));
  if (!data || typeof data !== 'object' || typeof (data as VisitorCleanupExecutionResult).deleted_count !== 'number') {
    throw new Error('Database operation failed.');
  }
  const result = data as VisitorCleanupExecutionResult;
  return {
    ...result,
    deleted_count: Number(result.deleted_count),
  };
}

export async function adminFetchSecuritySettings(
  userId: string
): Promise<AdminSecuritySettings | null> {
  if (resolveDataBackend() === 'local') {
    localSyncRenewalReminders();
    return localPortfolioApi.getSecuritySettings();
  }
  await supabase.rpc('sync_password_renewal_reminders');
  const { data, error } = await supabase
    .from('admin_security_settings')
    .select('*')
    .eq('owner_user_id', userId)
    .maybeSingle();
  if (error) throw new Error(mapSupabaseError(error));
  return (data as AdminSecuritySettings | null) ?? null;
}

export async function fetchLoginRenewalHint(): Promise<{
  has_owner: boolean;
  renewal_due: boolean;
  renewal_status?: string;
  days_remaining?: number;
}> {
  if (isLocalDbModeAllowed) {
    return localSyncRenewalReminders();
  }
  if (!isSupabaseConfigured) {
    return { has_owner: false, renewal_due: false };
  }
  const { data, error } = await supabase.rpc('get_login_renewal_status');
  if (error || !data) {
    return { has_owner: false, renewal_due: false };
  }
  return data as {
    has_owner: boolean;
    renewal_due: boolean;
    renewal_status?: string;
    days_remaining?: number;
  };
}

export async function adminFetchNotificationPreferences(
  userId: string
): Promise<NotificationPreferences | null> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.getNotificationPrefs();
  }
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(mapSupabaseError(error));
  return (data as NotificationPreferences | null) ?? null;
}

export async function adminUpsertNotificationPreferences(
  prefs: Omit<NotificationPreferences, 'updated_at'>
): Promise<NotificationPreferences> {
  if (resolveDataBackend() === 'local') {
    return localPortfolioApi.saveNotificationPrefs(prefs);
  }
  const { data, error } = await supabase
    .from('notification_preferences')
    .upsert(prefs, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw new Error(mapSupabaseError(error));
  return data as NotificationPreferences;
}

export async function importBackupToSupabase(
  backup: LocalDatabaseBackup,
  ownerUserId: string
): Promise<{ importedCounts: Record<string, number> }> {
  if (!isSupabaseConfigured) {
    throw new Error('Connect live Supabase before importing a local database backup.');
  }
  if (!ownerUserId) {
    throw new Error('Authenticated owner session required to import data into Supabase.');
  }

  const importedCounts: Record<string, number> = {};
  const categoryIdMap = new Map<string, string>();
  const submissionIdMap = new Map<string, string>();

  // 1. Upsert categories first matching existing slugs to avoid duplicates
  const existingCatsRes = await supabase.from('categories').select('id, slug');
  const existingBySlug = new Map<string, string>();
  (existingCatsRes.data ?? []).forEach((c: { id: string; slug: string }) => {
    existingBySlug.set(c.slug, c.id);
  });

  const catRows = (backup.data.categories ?? []).map((cat) => {
    const slug = String(cat.slug || '').trim();
    const mappedId = existingBySlug.get(slug) ?? toDeterministicUuid(cat.id);
    categoryIdMap.set(cat.id, mappedId);
    return sanitizeRowForPostgres(
      { ...cat, id: mappedId },
      { ownerField: 'user_id', ownerUserId }
    );
  });

  if (catRows.length > 0) {
    const { error } = await supabase.from('categories').upsert(catRows, { onConflict: 'id' });
    if (error) throw new Error(mapSupabaseError(error));
  }
  importedCounts.categories = catRows.length;

  // Map contact submissions first so notifications' related_submission_id stays intact
  const contactRows = (backup.data.contact_submissions ?? []).map((sub) => {
    const newId = toDeterministicUuid(sub.id);
    submissionIdMap.set(sub.id, newId);
    return sanitizeRowForPostgres(
      { ...sub, id: newId },
      { ownerField: 'owner_user_id', ownerUserId }
    );
  });

  const tableBatches: Array<{
    table: string;
    rows: Record<string, unknown>[];
  }> = [
    {
      table: 'profiles',
      rows: (backup.data.profiles ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    {
      table: 'experiences',
      rows: (backup.data.experiences ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'skills',
      rows: (backup.data.skills ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'education',
      rows: (backup.data.education ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'projects',
      rows: (backup.data.projects ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'certificates',
      rows: (backup.data.certificates ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'languages',
      rows: (backup.data.languages ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    {
      table: 'custom_contents',
      rows: (backup.data.custom_contents ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          categoryIdMap,
        })
      ),
    },
    {
      table: 'professional_snapshots',
      rows: (backup.data.professional_snapshots ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    {
      table: 'career_profiles',
      rows: (backup.data.career_profiles ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    {
      table: 'resume_settings',
      rows: (backup.data.resume_settings ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    {
      table: 'site_settings',
      rows: (backup.data.site_settings ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
    { table: 'contact_submissions', rows: contactRows },
    {
      table: 'visitor_events',
      rows: (backup.data.visitor_events ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'none',
          ownerUserId,
        })
      ),
    },
    {
      table: 'notifications',
      rows: (backup.data.notifications ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
          remapRelatedSubmissionMap: submissionIdMap,
        })
      ),
    },
    {
      table: 'activity_logs',
      rows: (backup.data.activity_logs ?? []).map((r) =>
        sanitizeRowForPostgres(r as unknown as Record<string, unknown>, {
          ownerField: 'user_id',
          ownerUserId,
        })
      ),
    },
  ];

  for (const batch of tableBatches) {
    if (batch.rows.length > 0) {
      const { error } = await supabase.from(batch.table).upsert(batch.rows, { onConflict: 'id' });
      if (error) throw new Error(`${batch.table}: ${mapSupabaseError(error)}`);
    }
    importedCounts[batch.table] = batch.rows.length;
  }

  return { importedCounts };
}
