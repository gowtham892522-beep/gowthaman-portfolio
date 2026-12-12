import type { VisitorEvent } from '../types/portfolio';

const SESSION_VISITOR_KEY = 'gp_anon_visitor_session_id';

export function getOrCreateAnonymousVisitorId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_VISITOR_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `anon-${crypto.randomUUID()}`
        : `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_VISITOR_KEY, generated);
    return generated;
  } catch {
    return `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function detectDeviceCategory(): VisitorEvent['device_category'] {
  if (typeof window === 'undefined') return 'Unknown';
  const width = window.innerWidth;
  if (width > 0 && width <= 640) return 'Mobile';
  if (width > 640 && width <= 1024) return 'Tablet';
  return 'Desktop';
}

export function detectBrowserCategory(): VisitorEvent['browser_category'] {
  if (typeof navigator === 'undefined') return 'Other';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Edge';
  if (ua.includes('OPR/') || ua.includes('Opera')) return 'Opera';
  if (ua.includes('Firefox/')) return 'Firefox';
  if (ua.includes('Chrome/') && !ua.includes('Edg/')) return 'Chrome';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Safari';
  return 'Other';
}

export function getReferralSource(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'Direct';
  try {
    const refUrl = new URL(document.referrer);
    if (refUrl.hostname === window.location.hostname) return 'Direct';
    return refUrl.hostname || 'Direct';
  } catch {
    return 'Direct';
  }
}
