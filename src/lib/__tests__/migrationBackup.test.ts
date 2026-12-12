import { describe, expect, it } from 'vitest';
import { SETUP_BASELINE_PORTFOLIO } from '../../data/setupBaselinePortfolio';
import { localPortfolioApi } from '../localPortfolioDb';
import {
  parseBackupJson,
  sanitizeRowForPostgres,
  toDeterministicUuid,
} from '../migrationBackup';
import { isLocalDbModeAllowed } from '../supabase';

describe('migrationBackup & production environment guard', () => {
  it('deterministically converts legacy non-UUID IDs into valid UUIDv4 strings and preserves valid UUIDs', () => {
    const existingUuid = '123e4567-e89b-12d3-a456-426614174000';
    expect(toDeterministicUuid(existingUuid)).toBe(existingUuid);

    const mapped1 = toDeterministicUuid('seed-profile');
    const mapped2 = toDeterministicUuid('seed-profile');
    expect(mapped1).toBe(mapped2);
    expect(mapped1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('exports a valid versioned JSON backup preserving seed/local records without modifying storage', () => {
    const backup = localPortfolioApi.exportBackup();
    expect(backup.version).toBe(1);
    expect(backup.counts.categories).toBeGreaterThanOrEqual(
      SETUP_BASELINE_PORTFOLIO.categories.length
    );

    const roundTrip = parseBackupJson(JSON.stringify(backup));
    expect(roundTrip.data.education.length).toBe(backup.data.education.length);
  });

  it('sanitizes empty dates/timestamps and remaps foreign keys for PostgreSQL', () => {
    const ownerId = 'aaaaaaaa-bbbb-4ccc-addd-eeeeeeeeeeee';
    const catMap = new Map<string, string>([['seed-cat-hr', '11111111-2222-4333-a444-555555555555']]);

    const cleaned = sanitizeRowForPostgres(
      {
        id: 'seed-exp-recilens',
        user_id: null,
        category_id: 'seed-cat-hr',
        end_date: '',
        created_at: '',
        updated_at: '',
      },
      { ownerField: 'user_id', ownerUserId: ownerId, categoryIdMap: catMap }
    );

    expect(cleaned.user_id).toBe(ownerId);
    expect(cleaned.category_id).toBe('11111111-2222-4333-a444-555555555555');
    expect(cleaned.end_date).toBeNull();
    expect('created_at' in cleaned).toBe(false);
    expect('updated_at' in cleaned).toBe(false);
  });

  it('allows local DB fallback in Vitest/dev mode only when Supabase is unconfigured', () => {
    expect(isLocalDbModeAllowed).toBe(true);
  });
});
