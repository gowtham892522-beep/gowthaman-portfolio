import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Compass, Sparkles } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import {
  CAREER_STAGE_RECOMMENDATIONS,
  DEFAULT_SECTION_ORDER,
  DEFAULT_VISIBLE_SECTIONS,
  SECTION_LABELS,
} from '../../../lib/careerStages';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminUpdateRow,
  logActivity,
} from '../../../services/portfolioService';
import {
  CAREER_STAGES,
  type CareerProfile,
  type CareerStage,
  type PortfolioSectionKey,
} from '../../../types/portfolio';

export function CareerProfileManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [recordId, setRecordId] = useState<string | undefined>();
  const [careerStage, setCareerStage] = useState<CareerStage>('Fresher');
  const [professionalStatus, setProfessionalStatus] = useState('Open to Opportunities');
  const [visibleSections, setVisibleSections] =
    useState<Record<PortfolioSectionKey, boolean>>(DEFAULT_VISIBLE_SECTIONS);
  const [sectionOrder, setSectionOrder] =
    useState<PortfolioSectionKey[]>(DEFAULT_SECTION_ORDER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<CareerProfile>('career_profiles', 'updated_at', false);
      if (rows[0]) {
        setRecordId(rows[0].id);
        setCareerStage(rows[0].career_stage);
        setProfessionalStatus(rows[0].professional_status || '');
        setVisibleSections({
          ...DEFAULT_VISIBLE_SECTIONS,
          ...(rows[0].visible_sections || {}),
        });
        setSectionOrder(
          rows[0].section_order?.length ? rows[0].section_order : DEFAULT_SECTION_ORDER
        );
      }
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const recommendation = CAREER_STAGE_RECOMMENDATIONS[careerStage];

  const applyRecommendedOrder = () => {
    setSectionOrder([...recommendation.suggestedOrder]);
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSectionOrder(next);
  };

  const saveCareerProfile = async () => {
    if (!user?.id) return;
    setSaving(true);
    const payload = {
      user_id: user.id,
      career_stage: careerStage,
      professional_status: professionalStatus.trim() || 'Open to Opportunities',
      visible_sections: visibleSections,
      section_order: sectionOrder,
    };

    try {
      if (recordId) {
        await adminUpdateRow('career_profiles', recordId, payload);
      } else {
        const created = await adminInsertRow<CareerProfile>('career_profiles', payload);
        setRecordId(created.id);
      }

      await logActivity(
        user.id,
        'update',
        'career_profile',
        `Updated career stage to ${careerStage}`,
        recordId
      );
      await notify({
        type: 'success',
        title: 'Career Stage Updated',
        message: `Career profile updated to ${careerStage}. Existing records were preserved.`,
        category: 'career',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        message: mapSupabaseError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card">Loading career profile...</div>;

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Career Profile Management</h2>
          <p className="muted">
            Adapt portfolio emphasis from Student to Fresher to Experienced without deleting any saved records.
          </p>
        </div>
      </div>

      <div className="card form-card">
        <div className="form-row-2">
          <div className="form-field">
            <label>Current Career Stage</label>
            <div className="stage-cards-grid">
              {CAREER_STAGES.map((stage) => {
                const active = careerStage === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    className={`stage-option-card ${active ? 'is-active' : ''}`}
                    onClick={() => setCareerStage(stage)}
                  >
                    <Compass size={16} />
                    <strong>{stage}</strong>
                    <span>{CAREER_STAGE_RECOMMENDATIONS[stage].tagline}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-field">
            <label>Professional Availability Status</label>
            <input
              type="text"
              value={professionalStatus}
              onChange={(e) => setProfessionalStatus(e.target.value)}
              placeholder="e.g. Open to HR & Management Roles"
            />

            <div className="recommendation-box">
              <div className="card-title-icon">
                <Sparkles size={16} className="text-royal" />
                <strong>Recommended Sections for {careerStage}</strong>
              </div>
              <p className="muted-sm">{recommendation.recommendedSummary}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={applyRecommendedOrder}
              >
                Apply Recommended Section Order
              </button>
            </div>
          </div>
        </div>

        <div className="form-field">
          <label>Public Section Visibility & Display Order (Owner Controlled)</label>
          <div className="section-order-list">
            {sectionOrder.map((key, idx) => (
              <div key={key} className="section-order-row">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={visibleSections[key] ?? true}
                    onChange={(e) =>
                      setVisibleSections((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                  />
                  <span>{SECTION_LABELS[key] || key}</span>
                </label>

                <div className="admin-item-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveSection(idx, -1)}
                    disabled={idx === 0}
                    title="Move up"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveSection(idx, 1)}
                    disabled={idx === sectionOrder.length - 1}
                    title="Move down"
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="form-actions-bar">
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void saveCareerProfile()}
          >
            {saving ? 'Saving...' : 'Save & Publish Career Profile'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
