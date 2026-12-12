/**
 * Real Supabase Integration & RLS Verification Script
 * Run with:
 *   VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run verify:supabase
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

if (!url || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.');
  process.exit(1);
}

const anonClient = createClient(url, anonKey);
const adminClient = createClient(url, anonKey);

async function main() {
  console.log('1. Testing public anonymous read access (published content only)...');
  const { error: catErr } = await anonClient.from('categories').select('id, name').limit(5);
  if (catErr) throw new Error(`Public categories read failed: ${catErr.message}`);

  console.log('2. Verifying RLS blocks anonymous reads of admin notifications, analytics & contact submissions...');
  const { data: notifAnon } = await anonClient.from('notifications').select('id');
  const { data: logAnon } = await anonClient.from('activity_logs').select('id');
  const { data: visitAnon } = await anonClient.from('visitor_events').select('id');
  const { data: contactAnon } = await anonClient.from('contact_submissions').select('id');
  if (
    (notifAnon?.length ?? 0) > 0 ||
    (logAnon?.length ?? 0) > 0 ||
    (visitAnon?.length ?? 0) > 0 ||
    (contactAnon?.length ?? 0) > 0
  ) {
    throw new Error('SECURITY FAILURE: Anonymous user could read private admin logs, notifications, analytics, or contact messages!');
  }

  console.log('3. Verifying RLS blocks anonymous writes...');
  const { error: anonInsertErr } = await anonClient.from('categories').insert({
    name: 'Unauthorized',
    slug: 'unauthorized-test',
  });
  if (!anonInsertErr) {
    throw new Error('SECURITY FAILURE: Anonymous user inserted into categories!');
  }

  if (!adminEmail || !adminPassword) {
    console.log('Skipping authenticated admin CRUD checks (ADMIN_EMAIL / ADMIN_PASSWORD not provided).');
    console.log('Public & RLS checks PASSED.');
    return;
  }

  console.log('4. Signing in as Admin Owner...');
  const { data: authData, error: authErr } = await adminClient.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });
  if (authErr || !authData.user) {
    throw new Error(`Admin login failed: ${authErr?.message}`);
  }
  const uid = authData.user.id;
  await adminClient.rpc('bootstrap_admin_owner');

  console.log('5. Testing Custom Category creation, editing, and cleanup...');
  const { data: cat, error: createCatErr } = await adminClient
    .from('categories')
    .insert({
      user_id: uid,
      name: 'Verification Category',
      slug: `verification-category-${Date.now()}`,
      icon: 'Sparkles',
      colour: '#2563eb',
      module_scope: 'experience',
      display_order: 99,
      is_active: true,
      is_published: true,
    })
    .select()
    .single();
  if (createCatErr || !cat) throw new Error(`Create category failed: ${createCatErr?.message}`);

  console.log('6. Testing Experience creation & category association protection...');
  const { data: exp, error: expErr } = await adminClient
    .from('experiences')
    .insert({
      user_id: uid,
      category_id: cat.id,
      title: 'Verification Role',
      company_name: 'Verification Org',
      employment_type: 'Full-time',
      start_date: '2025-01-01',
      is_current: true,
      is_published: true,
    })
    .select()
    .single();
  if (expErr || !exp) throw new Error(`Create experience failed: ${expErr?.message}`);

  // Expect RESTRICT foreign key to block deleting category while experience references it
  const { error: blockedDelErr } = await adminClient.from('categories').delete().eq('id', cat.id);
  if (!blockedDelErr) {
    throw new Error('Expected FK RESTRICT to block deleting category with associated experience!');
  }

  console.log('7. Cleaning up verification records...');
  await adminClient.from('experiences').delete().eq('id', exp.id);
  await adminClient.from('categories').delete().eq('id', cat.id);

  console.log('All real Supabase integration & RLS checks PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
