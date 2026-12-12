import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { localAuthApi } from '../lib/localPortfolioDb';
import {
  FIXED_ADMIN_EMAIL,
  isFixedAdminEmail,
  validatePasswordRules,
} from '../lib/passwordPolicy';
import {
  isLocalDbModeAllowed,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  passwordRecoveryMode: boolean;
  isLocalDbMode: boolean;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  setupInitialPassword: (
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsEmailConfirmation?: boolean }>;
  sendPasswordRecovery: () => Promise<{ ok: boolean; error?: string }>;
  updateAdminPassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  clearPasswordRecoveryMode: () => void;
  signOut: () => Promise<void>;
  verifyAdminStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);

  const verifyAdminStatus = useCallback(async (): Promise<boolean> => {
    if (isLocalDbModeAllowed) {
      const localOwner = localAuthApi.getActiveOwner();
      if (localOwner) {
        setUser({ id: localOwner.id, email: localOwner.email } as unknown as User);
        setIsAdmin(true);
        setAuthError(null);
        return true;
      }
      setUser(null);
      setIsAdmin(false);
      return false;
    }

    if (!isSupabaseConfigured) {
      setUser(null);
      setIsAdmin(false);
      setAuthError(
        'Production Supabase configuration missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
      );
      return false;
    }

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user || !isFixedAdminEmail(userData.user.email)) {
      setIsAdmin(false);
      if (userData.user) {
        setAuthError(
          `Permission denied. Only ${FIXED_ADMIN_EMAIL} is authorized to access the Admin Portal.`
        );
      }
      return false;
    }

    const { data: bootstrapped, error: rpcError } = await supabase.rpc('bootstrap_admin_owner');
    if (!rpcError && bootstrapped === true) {
      setIsAdmin(true);
      setAuthError(null);
      await supabase.rpc('sync_password_renewal_reminders');
      return true;
    }

    const { data: ownerRow } = await supabase
      .from('admin_owners')
      .select('user_id, email')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    const authorized = Boolean(ownerRow?.user_id) && isFixedAdminEmail(ownerRow?.email);
    setIsAdmin(authorized);
    if (!authorized) {
      setAuthError('Permission denied. This account is not the authorized portfolio owner.');
    } else {
      await supabase.rpc('sync_password_renewal_reminders');
    }
    return authorized;
  }, []);

  useEffect(() => {
    if (isLocalDbModeAllowed || !isSupabaseConfigured) {
      void verifyAdminStatus().finally(() => setLoading(false));
      return;
    }

    let active = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        if (data.session?.user) {
          await verifyAdminStatus();
        } else {
          setIsAdmin(false);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        void verifyAdminStatus();
      } else {
        setIsAdmin(false);
        setAuthError(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [verifyAdminStatus]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isFixedAdminEmail(email)) {
        const msg = `Only ${FIXED_ADMIN_EMAIL} is permitted to sign in to the Admin Portal.`;
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      setAuthError(null);

      if (isLocalDbModeAllowed) {
        const localRes = await localAuthApi.signIn(email, password);
        if (!localRes.ok) {
          setAuthError(localRes.error || 'Authentication failed.');
          return localRes;
        }
        await verifyAdminStatus();
        return { ok: true };
      }

      if (!isSupabaseConfigured) {
        const msg =
          'Production Supabase configuration missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: FIXED_ADMIN_EMAIL,
        password,
      });
      if (error || !data.user) {
        const msg = error?.message || 'Authentication failed.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      const authorized = await verifyAdminStatus();
      if (!authorized) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Permission denied.' };
      }
      return { ok: true };
    },
    [verifyAdminStatus]
  );

  const setupInitialPassword = useCallback(
    async (
      password: string
    ): Promise<{ ok: boolean; error?: string; needsEmailConfirmation?: boolean }> => {
      const report = validatePasswordRules(password);
      if (!report.allValid) {
        return { ok: false, error: 'Password does not satisfy all 5 security requirements.' };
      }

      if (isLocalDbModeAllowed) {
        const localRes = await localAuthApi.setupInitialPassword(password);
        if (localRes.ok) {
          await verifyAdminStatus();
        }
        return localRes;
      }

      if (!isSupabaseConfigured) {
        return {
          ok: false,
          error:
            'Production Supabase configuration missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: FIXED_ADMIN_EMAIL,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/admin`,
        },
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      if (data.session && data.user) {
        const authorized = await verifyAdminStatus();
        if (authorized) {
          await supabase.rpc('record_password_change');
          return { ok: true };
        }
        await supabase.auth.signOut();
        return { ok: false, error: 'Admin owner already exists or permission denied.' };
      }

      return { ok: true, needsEmailConfirmation: true };
    },
    [verifyAdminStatus]
  );

  const sendPasswordRecovery = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        error:
          'Email recovery requires live Supabase Auth (.env). In local development mode, reset via browser storage or configure Supabase Auth.',
      };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(FIXED_ADMIN_EMAIL, {
      redirectTo: `${window.location.origin}/admin?mode=recovery`,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }, []);

  const updateAdminPassword = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      const report = validatePasswordRules(newPassword);
      if (!report.allValid) {
        return { ok: false, error: 'Password does not satisfy all 5 security requirements.' };
      }

      if (isLocalDbModeAllowed) {
        const res = await localAuthApi.updatePassword(newPassword);
        if (res.ok) setPasswordRecoveryMode(false);
        return res;
      }

      if (!isSupabaseConfigured) {
        return {
          ok: false,
          error:
            'Production Supabase configuration missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
        };
      }

      const { data: validOnServer } = await supabase.rpc('validate_password_policy', {
        candidate: newPassword,
      });
      if (validOnServer === false) {
        return { ok: false, error: 'Server rejected password strength policy.' };
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: error.message };
      }

      await supabase.rpc('record_password_change');
      setPasswordRecoveryMode(false);
      return { ok: true };
    },
    []
  );

  const clearPasswordRecoveryMode = useCallback(() => {
    setPasswordRecoveryMode(false);
  }, []);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    } else {
      localAuthApi.signOut();
    }
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setPasswordRecoveryMode(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAdmin,
        loading,
        authError,
        passwordRecoveryMode,
        isLocalDbMode: isLocalDbModeAllowed,
        signIn,
        setupInitialPassword,
        sendPasswordRecovery,
        updateAdminPassword,
        clearPasswordRecoveryMode,
        signOut,
        verifyAdminStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
