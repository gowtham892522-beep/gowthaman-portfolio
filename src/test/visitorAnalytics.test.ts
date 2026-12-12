import { describe, expect, it } from 'vitest';
import {
  detectBrowserCategory,
  detectDeviceCategory,
  getOrCreateAnonymousVisitorId,
  getReferralSource,
} from '../lib/visitorAnalytics';

describe('Privacy-conscious visitor analytics helpers', () => {
  it('generates a stable session-scoped anonymous visitor ID without personal data', () => {
    const first = getOrCreateAnonymousVisitorId();
    const second = getOrCreateAnonymousVisitorId();
    expect(first).toBe(second);
    expect(first.startsWith('anon-')).toBe(true);
  });

  it('detects device, browser, and referral categories safely', () => {
    expect(['Desktop', 'Tablet', 'Mobile', 'Unknown']).toContain(detectDeviceCategory());
    expect(['Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Other']).toContain(
      detectBrowserCategory()
    );
    expect(getReferralSource()).toBe('Direct');
  });
});
