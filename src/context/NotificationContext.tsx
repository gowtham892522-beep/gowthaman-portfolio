import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { localAuthApi, localPortfolioApi } from '../lib/localPortfolioDb';
import {
  isLocalDbModeAllowed,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import type { NotificationRecord, NotificationType, ToastMessage } from '../types/portfolio';

interface NotifyOptions {
  title?: string;
  message: string;
  type: NotificationType;
  category?: string;
  durationMs?: number;
  persistToDatabase?: boolean;
  userId?: string | null;
}

interface NotificationContextValue {
  toasts: ToastMessage[];
  notifications: NotificationRecord[];
  unreadCount: number;
  loadingHistory: boolean;
  notify: (options: NotifyOptions) => Promise<void>;
  dismissToast: (id: string) => void;
  refreshNotifications: (userId: string) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAsUnread: (id: string) => Promise<void>;
  markAllAsRead: (userId: string) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export const DEFAULT_TOAST_DURATION_MS = 4500;

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const activeUserIdRef = useRef<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const fullToast: ToastMessage = { ...toast, id };
      setToasts((prev) => [fullToast, ...prev].slice(0, 6));

      if (toast.durationMs > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, toast.durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  const refreshNotifications = useCallback(async (userId: string) => {
    if (!userId) return;
    activeUserIdRef.current = userId;
    if (isLocalDbModeAllowed) {
      setNotifications(
        localPortfolioApi.fetchTable<NotificationRecord>('notifications', 'created_at', false)
      );
      return;
    }
    if (!isSupabaseConfigured) {
      return;
    }

    setLoadingHistory(true);
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (!error && data) {
        setNotifications(data as NotificationRecord[]);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (isLocalDbModeAllowed) {
      const owner = localAuthApi.getActiveOwner();
      if (owner) {
        activeUserIdRef.current = owner.id;
        void refreshNotifications(owner.id);
      }
      return;
    }
    if (!isSupabaseConfigured) {
      return;
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      activeUserIdRef.current = uid;
      if (uid) {
        void refreshNotifications(uid);
      } else {
        setNotifications([]);
      }
    });

    const channel = supabase
      .channel('admin-notifications-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => {
          if (activeUserIdRef.current) {
            void refreshNotifications(activeUserIdRef.current);
          }
        }
      )
      .subscribe();

    return () => {
      authListener.subscription.unsubscribe();
      void supabase.removeChannel(channel);
    };
  }, [refreshNotifications]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const notify = useCallback(
    async ({
      title,
      message,
      type,
      category = 'system',
      durationMs = DEFAULT_TOAST_DURATION_MS,
      persistToDatabase = false,
      userId,
    }: NotifyOptions) => {
      addToast({ title, message, type, durationMs });

      const resolvedUid = userId ?? activeUserIdRef.current;
      if (persistToDatabase && resolvedUid) {
        if (isLocalDbModeAllowed) {
          const inserted = localPortfolioApi.insertRow<NotificationRecord>('notifications', {
            user_id: resolvedUid,
            title: title || (type === 'error' ? 'Operation Error' : 'Admin Update'),
            message,
            notification_type: type,
            category,
            is_read: false,
          });
          setNotifications((prev) => [inserted, ...prev]);
          return;
        }
        if (!isSupabaseConfigured) {
          return;
        }

        const { data, error } = await supabase
          .from('notifications')
          .insert({
            user_id: resolvedUid,
            title: title || (type === 'error' ? 'Operation Error' : 'Admin Update'),
            message,
            notification_type: type,
            category,
            is_read: false,
          })
          .select()
          .single();

        if (!error && data) {
          setNotifications((prev) => [data as NotificationRecord, ...prev]);
        }
      }
    },
    [addToast]
  );

  const markAsRead = useCallback(async (id: string) => {
    if (isLocalDbModeAllowed) {
      localPortfolioApi.updateRow('notifications', id, { is_read: true });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      return;
    }
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    }
  }, []);

  const markAsUnread = useCallback(async (id: string) => {
    if (isLocalDbModeAllowed) {
      localPortfolioApi.updateRow('notifications', id, { is_read: false });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: false } : n)));
      return;
    }
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('notifications').update({ is_read: false }).eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: false } : n)));
    }
  }, []);

  const markAllAsRead = useCallback(async (userId: string) => {
    if (!userId) return;
    if (isLocalDbModeAllowed) {
      notifications.forEach((n) => {
        if (!n.is_read) localPortfolioApi.updateRow('notifications', n.id, { is_read: true });
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      return;
    }
    if (!isSupabaseConfigured) return;
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (!error) {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }, [notifications]);

  const deleteNotification = useCallback(async (id: string) => {
    if (isLocalDbModeAllowed) {
      localPortfolioApi.permanentDeleteRow('notifications', id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      return;
    }
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <NotificationContext.Provider
      value={{
        toasts,
        notifications,
        unreadCount,
        loadingHistory,
        notify,
        dismissToast,
        refreshNotifications,
        markAsRead,
        markAsUnread,
        markAllAsRead,
        deleteNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
