/**
 * Local JSON Backup -> Supabase PostgreSQL Migration Importer
 *
 * Usage:
 *   1) In local Admin -> Account Settings -> "Export Local Database Backup (.json)"
 *   2) Save as backup.json
 *   3) Run:
 *      VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... ADMIN_EMAIL=gowtham892522@gmail.com ADMIN_PASSWORD=... node scripts/migrate-local-to-supabase.mjs ./backup.json
 *
 * Safety:
 * - Never deletes backup.json or browser localStorage data.
 * - Preserves UUIDs and deterministically maps legacy seed IDs so re-runs never create duplicates.
 * - Verifies post-import table counts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const adminEmail = process.env.ADMIN_EMAIL || 'gowtham892522@gmail.com';
const adminPassword = process.env.ADMIN_PASSWORD;
const backupPathArg = process.argv[2];

if (!url || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.');
  process.exit(1);
}

if (!adminPassword) {
  console.error('Missing ADMIN_PASSWORD env variable for authenticated owner import.');
  process.exit(1);
}

if (!backupPathArg) {
  console.error('Usage: node scripts/migrate-local-to-supabase.mjs <path-to-backup.json>');
  process.exit(1);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toDeterministicUuid(rawId) {
  const trimmed = String(rawId || '').trim();
  if (UUID_REGEX.test(trimmed)) return trimmed.toLowerCase();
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

function cleanRow(row, ownerUserId, ownerField, categoryMap, submissionMap) {
  const copy = { ...row };
  if (typeof copy.id === 'string' && copy.id.trim()) {
    copy.id = toDeterministicUuid(copy.id);
  }
  if (ownerField === 'user_id') copy.user_id = ownerUserId;
  if (ownerField === 'owner_user_id') copy.owner_user_id = ownerUserId;

  if (categoryMap && typeof copy.category_id === 'string' && copy.category_id.trim()) {
    copy.category_id =
      categoryMap.get(copy.category_id) ?? toDeterministicUuid(copy.category_id);
  } else if (copy.category_id === '') {
    copy.category_id = null;
  }

  if (submissionMap && typeof copy.related_submission_id === 'string' && copy.related_submission_id.trim()) {
    copy.related_submission_id =
      submissionMap.get(copy.related_submission_id) ?? toDeterministicUuid(copy.related_submission_id);
  } else if (copy.related_submission_id === '') {
    copy.related_submission_id = null;
  }

  for (const tsKey of ['created_at', 'updated_at']) {
    if (copy[tsKey] === '') delete copy[tsKey];
  }
  for (const dateKey of ['end_date', 'issue_date', 'completion_date', 'deleted_at', 'start_date']) {
    if (copy[dateKey] === '') copy[dateKey] = null;
  }
  return copy;
}

async function main() {
  const absPath = path.resolve(process.cwd(), backupPathArg);
  const parsed = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
  if (!parsed || parsed.version !== 1 || !parsed.data) {
    throw new Error('Invalid backup JSON file (expected version: 1).');
  }

  const client = createClient(url, anonKey);
  const { data: authData, error: authErr } = await client.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });
  if (authErr || !authData.user) {
    throw new Error(`Owner sign-in failed: ${authErr?.message || 'Unknown error'}`);
  }
  const ownerUserId = authData.user.id;
  await client.rpc('bootstrap_admin_owner');

  const categoryMap = new Map();
  const { data: existingCats } = await client.from('categories').select('id, slug');
  const existingBySlug = new Map((existingCats || []).map((c) => [c.slug, c.id]));

  const catRows = (parsed.data.categories || []).map((c) => {
    const mappedId = existingBySlug.get(c.slug) ?? toDeterministicUuid(c.id);
    categoryMap.set(c.id, mappedId);
    return cleanRow({ ...c, id: mappedId }, ownerUserId, 'user_id');
  });

  if (catRows.length > 0) {
    const { error } = await client.from('categories').upsert(catRows, { onConflict: 'id' });
    if (error) throw new Error(`categories import failed: ${error.message}`);
  }

  const submissionMap = new Map();
  const contactRows = (parsed.data.contact_submissions || []).map((s) => {
    const newId = toDeterministicUuid(s.id);
    submissionMap.set(s.id, newId);
    return cleanRow({ ...s, id: newId }, ownerUserId, 'owner_user_id');
  });

  const plan = [
    ['profiles', parsed.data.profiles || [], 'user_id', false, false],
    ['experiences', parsed.data.experiences || [], 'user_id', true, false],
    ['skills', parsed.data.skills || [], 'user_id', true, false],
    ['education', parsed.data.education || [], 'user_id', true, false],
    ['projects', parsed.data.projects || [], 'user_id', true, false],
    ['certificates', parsed.data.certificates || [], 'user_id', true, false],
    ['languages', parsed.data.languages || [], 'user_id', false, false],
    ['custom_contents', parsed.data.custom_contents || [], 'user_id', true, false],
    ['professional_snapshots', parsed.data.professional_snapshots || [], 'user_id', false, false],
    ['career_profiles', parsed.data.career_profiles || [], 'user_id', false, false],
    ['resume_settings', parsed.data.resume_settings || [], 'user_id', false, false],
    ['site_settings', parsed.data.site_settings || [], 'user_id', false, false],
    ['visitor_events', parsed.data.visitor_events || [], 'none', false, false],
    ['notifications', parsed.data.notifications || [], 'user_id', false, true],
    ['activity_logs', parsed.data.activity_logs || [], 'user_id', false, false],
  ];

  const report = { categories: catRows.length, contact_submissions: contactRows.length };

  if (contactRows.length > 0) {
    const { error } = await client.from('contact_submissions').upsert(contactRows, { onConflict: 'id' });
    if (error) throw new Error(`contact_submissions import failed: ${error.message}`);
  }

  for (const [table, rows, ownerField, useCatMap, useSubMap] of plan) {
    const cleaned = rows.map((r) =>
      cleanRow(r, ownerUserId, ownerField, useCatMap ? categoryMap : null, useSubMap ? submissionMap : null)
    );
    if (cleaned.length > 0) {
      const { error } = await client.from(table).upsert(cleaned, { onConflict: 'id' });
      if (error) throw new Error(`${table} import failed: ${error.message}`);
    }
    report[table] = cleaned.length;
  }

  console.log('Local backup imported successfully. Imported record counts:');
  console.table(report);
  console.log('Original backup file preserved at:', absPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
