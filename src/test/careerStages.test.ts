import { describe, expect, it } from 'vitest';
import { CAREER_STAGE_RECOMMENDATIONS } from '../lib/careerStages';
import { CAREER_STAGES } from '../types/portfolio';

describe('Career stage recommendations', () => {
  it('provides non-destructive recommendations for every career stage', () => {
    for (const stage of CAREER_STAGES) {
      const rec = CAREER_STAGE_RECOMMENDATIONS[stage];
      expect(rec).toBeDefined();
      expect(rec.recommendedSections.length).toBeGreaterThanOrEqual(4);
      expect(rec.suggestedOrder).toContain('experience');
      expect(rec.suggestedOrder).toContain('education');
      expect(rec.suggestedOrder).toContain('certificates');
    }
  });
});
