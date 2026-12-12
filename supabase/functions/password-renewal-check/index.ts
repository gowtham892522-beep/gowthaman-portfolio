// Scheduled Supabase Edge Function for 6-month password renewal reminders
// Invoke via Supabase Cron (e.g. daily) using SUPABASE_SERVICE_ROLE_KEY inside Edge Function env.
import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

serve(async () => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase server credentials' }), { status: 500 });
  }

  const supabase = createClient(url, serviceKey);
  const { data, error } = await supabase.rpc('sync_password_renewal_reminders');
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ ok: true, result: data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
