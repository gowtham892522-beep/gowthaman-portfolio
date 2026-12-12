import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { mapSupabaseError, parseLines } from '../../../lib/validation';
import { adminFetchTable, adminUpsertProfile, logActivity } from '../../../services/portfolioService';
import type { Profile } from '../../../types/portfolio';

export function AboutManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [profile, setProfile] = useState<Partial<Profile>>({});
  const [paragraphsText, setParagraphsText] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<Profile>('profiles', 'created_at', true);
      if (rows[0]) {
        setProfile(rows[0]);
        setParagraphsText((rows[0].about_paragraphs || []).join('\n\n'));
        setHighlightsText((rows[0].about_highlights || []).join('\n'));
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

  const handleSave = async (publishState?: boolean) => {
    if (!user?.id || saving) return;
    setSaving(true);
    try {
      const nextPublished = publishState !== undefined ? publishState : (profile.is_published ?? true);
      const paragraphs = paragraphsText
        .split(/\r?\n\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean);

      const saved = await adminUpsertProfile({
        ...profile,
        user_id: user.id,
        full_name: profile.full_name || 'Gowthaman D',
        about_heading: (profile.about_heading || '').trim() || `About ${profile.full_name || 'Gowthaman D'}`,
        about_intro: (profile.about_intro || '').trim(),
        about_paragraphs: paragraphs,
        about_highlights: parseLines(highlightsText),
        career_info: (profile.career_info || '').trim(),
        is_published: nextPublished,
      });
      setProfile(saved);
      await logActivity(user.id, 'update', 'about', 'Updated About & Career Information', saved.id);
      await notify({
        type: 'success',
        title: 'About Updated',
        message: 'Profile updated successfully!',
        category: 'about',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        message: mapSupabaseError(err),
        category: 'about',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card">Loading about section...</div>;

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>About Management</h2>
          <p className="muted">
            Manage heading, introduction, narrative paragraphs, career objective, and highlights.
          </p>
        </div>
        <span className={`status-pill ${profile.is_published ? 'is-published' : 'is-draft'}`}>
          {profile.is_published ? 'Published' : 'Draft'}
        </span>
      </div>

      <div className="card form-card">
        <div className="form-row-2">
          <div className="form-field">
            <label>About Heading</label>
            <input
              type="text"
              value={profile.about_heading || ''}
              onChange={(e) => setProfile((p) => ({ ...p, about_heading: e.target.value }))}
              placeholder="e.g. About Gowthaman D"
            />
          </div>
          <div className="form-field">
            <label>Section Intro / Eyebrow</label>
            <input
              type="text"
              value={profile.about_intro || ''}
              onChange={(e) => setProfile((p) => ({ ...p, about_intro: e.target.value }))}
              placeholder="e.g. Introduction"
            />
          </div>
        </div>

        <div className="form-field">
          <label>Hero Professional Summary</label>
          <textarea
            rows={3}
            value={profile.summary || ''}
            onChange={(e) => setProfile((p) => ({ ...p, summary: e.target.value }))}
            placeholder="Concise recruiter-facing executive summary..."
          />
        </div>

        <div className="form-field">
          <label>About Description</label>
          <textarea
            rows={4}
            value={profile.about_text || ''}
            onChange={(e) => setProfile((p) => ({ ...p, about_text: e.target.value }))}
            placeholder="Primary introduction narrative..."
          />
        </div>

        <div className="form-field">
          <label>Additional About Paragraphs (separate paragraphs with a blank line)</label>
          <textarea
            rows={4}
            value={paragraphsText}
            onChange={(e) => setParagraphsText(e.target.value)}
            placeholder="Paragraph 1...&#10;&#10;Paragraph 2..."
          />
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <label>Career Objective</label>
            <textarea
              rows={3}
              value={profile.career_objective || ''}
              onChange={(e) => setProfile((p) => ({ ...p, career_objective: e.target.value }))}
              placeholder="Your professional goals and target impact..."
            />
          </div>
          <div className="form-field">
            <label>Career Information Banner</label>
            <textarea
              rows={3}
              value={profile.career_info || ''}
              onChange={(e) => setProfile((p) => ({ ...p, career_info: e.target.value }))}
              placeholder="e.g. MBA Candidate (2025–2027) · HR Operations & Business Analytics"
            />
          </div>
        </div>

        <div className="form-field">
          <label>Key Highlights (one per line)</label>
          <textarea
            rows={4}
            value={highlightsText}
            onChange={(e) => setHighlightsText(e.target.value)}
            placeholder="HR Operations & Talent Coordination&#10;Verified Certifications"
          />
        </div>

        <div className="form-actions-bar">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void handleSave(false)}>
            Save Draft
          </button>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void handleSave()}>
            Save Changes
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleSave(true)}>
            Publish
          </button>
          {profile.is_published && (
            <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void handleSave(false)}>
              Unpublish
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
