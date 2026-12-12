import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const isUnitTestEnv = import.meta.env.MODE === 'test';

const rawUrl = isUnitTestEnv ? '' : (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = isUnitTestEnv ? '' : (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

const hasValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    const isSecureRemote = parsed.protocol === 'https:';
    const isLocalCli =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return (isSecureRemote || isLocalCli) && !parsed.hostname.includes('your-project-id');
  } catch {
    return false;
  }
};

const isSafePublicKey = (value: string): boolean =>
  Boolean(value) &&
  !value.includes('your-supabase') &&
  !value.startsWith('sb_secret_');

export const isSupabaseConfigured =
  hasValidHttpUrl(rawUrl) && isSafePublicKey(rawAnonKey);

// Browser localStorage persistence is strictly restricted to Vite dev/test environments.
// Production builds require live VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
export const isLocalDbModeAllowed = Boolean(import.meta.env.DEV) && !isSupabaseConfigured;
export const isMissingProductionConfig = Boolean(import.meta.env.PROD) && !isSupabaseConfigured;

// Provide safe placeholder values only so createClient does not crash before env configuration;
// all database calls check isSupabaseConfigured before querying Supabase.
export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? rawUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? rawAnonKey : 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
