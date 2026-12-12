import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { isValidEmail, isValidUrl, mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTable,
  adminUpsertProfile,
  deleteStorageFile,
  logActivity,
  uploadStorageFile,
} from '../../../services/portfolioService';
import type { Profile, SocialLinkItem } from '../../../types/portfolio';

export function ProfileManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [profile, setProfile] = useState<Partial<Profile>>({
    full_name: 'Gowthaman D',
    headline: '',
    email: '',
    phone: '',
    linkedin_url: '',
    github_url: '',
    website_url: '',
    location: '',
    avatar_url: '',
    avatar_path: '',
    social_links: [],
    is_published: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<Profile>('profiles', 'created_at', true);
      if (rows[0]) {
        setProfile(rows[0]);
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

  const handlePhotoUpload = async (file: File | null) => {
    if (!file || !user?.id) return;
    setUploadingPhoto(true);
    try {
      const { publicUrl, path } = await uploadStorageFile('avatars', user.id, file, 'image');
      if (profile.avatar_path) {
        await deleteStorageFile('avatars', profile.avatar_path);
      }
      const saved = await adminUpsertProfile({
        ...profile,
        user_id: user.id,
        avatar_url: publicUrl,
        avatar_path: path,
      });
      setProfile(saved);
      await logActivity(user.id, 'upload', 'profile', 'Uploaded profile photograph', saved.id);
      await notify({
        type: 'success',
        title: 'Photo Uploaded',
        message: 'Profile photo uploaded successfully!',
        category: 'profile',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        title: 'Photo Upload Failed',
        message: err instanceof Error ? err.message : 'Upload failed. Please try again.',
        category: 'profile',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const saveProfile = async (publishState?: boolean) => {
    if (!user?.id) return;
    if (!profile.full_name?.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }
    if (profile.email && !isValidEmail(profile.email)) {
      await notify({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (
      !isValidUrl(profile.linkedin_url || '') ||
      !isValidUrl(profile.github_url || '') ||
      !isValidUrl(profile.website_url || '')
    ) {
      await notify({ type: 'error', message: 'Please enter valid URLs starting with https:// or http://.' });
      return;
    }

    setSaving(true);
    try {
      const nextPublished = publishState !== undefined ? publishState : (profile.is_published ?? true);
      const saved = await adminUpsertProfile({
        ...profile,
        user_id: user.id,
        is_published: nextPublished,
      });
      setProfile(saved);
      await logActivity(
        user.id,
        publishState === true ? 'publish' : publishState === false ? 'unpublish' : 'update',
        'profile',
        `Profile updated (${nextPublished ? 'Published' : 'Draft'})`,
        saved.id
      );
      await notify({
        type: 'success',
        title: 'Profile Saved',
        message: 'Profile updated successfully!',
        category: 'profile',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        title: 'Save Failed',
        message: mapSupabaseError(err),
        category: 'profile',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const socialLinks: SocialLinkItem[] = profile.social_links || [];

  const updateSocial = (idx: number, field: keyof SocialLinkItem, value: string) => {
    const next = [...socialLinks];
    next[idx] = { ...next[idx], [field]: value };
    setProfile((p) => ({ ...p, social_links: next }));
  };

  if (loading) {
    return <div className="card">Loading profile settings...</div>;
  }

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Profile Management</h2>
          <p className="muted">Update identity, contact details, photo, and social links.</p>
        </div>
        <span className={`status-pill ${profile.is_published ? 'is-published' : 'is-draft'}`}>
          {profile.is_published ? 'Published' : 'Draft'}
        </span>
      </div>

      <div className="card form-card">
        <div className="avatar-upload-row">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="Profile" className="admin-avatar-preview" />
          ) : (
            <div className="admin-avatar-placeholder">GD</div>
          )}
          <div>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Profile Photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={uploadingPhoto}
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
              />
            </label>
            <p className="muted-sm">PNG, JPG, or WebP up to 5 MB.</p>
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <label>Full Name *</label>
            <input
              type="text"
              value={profile.full_name || ''}
              onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
              required
            />
          </div>
          <div className="form-field">
            <label>Professional Headline</label>
            <input
              type="text"
              value={profile.headline || ''}
              onChange={(e) => setProfile((p) => ({ ...p, headline: e.target.value }))}
              placeholder="e.g. Human Resource Management Professional"
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="form-field">
            <label>Email</label>
            <input
              type="email"
              value={profile.email || ''}
              onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
          <div className="form-field">
            <label>Phone</label>
            <input
              type="text"
              value={profile.phone || ''}
              onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>
          <div className="form-field">
            <label>Location</label>
            <input
              type="text"
              value={profile.location || ''}
              onChange={(e) => setProfile((p) => ({ ...p, location: e.target.value }))}
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="form-field">
            <label>LinkedIn URL</label>
            <input
              type="url"
              value={profile.linkedin_url || ''}
              onChange={(e) => setProfile((p) => ({ ...p, linkedin_url: e.target.value }))}
              placeholder="https://linkedin.com/in/..."
            />
          </div>
          <div className="form-field">
            <label>GitHub URL</label>
            <input
              type="url"
              value={profile.github_url || ''}
              onChange={(e) => setProfile((p) => ({ ...p, github_url: e.target.value }))}
              placeholder="https://github.com/..."
            />
          </div>
          <div className="form-field">
            <label>Website URL</label>
            <input
              type="url"
              value={profile.website_url || ''}
              onChange={(e) => setProfile((p) => ({ ...p, website_url: e.target.value }))}
              placeholder="https://..."
            />
          </div>
        </div>

        <div className="form-field">
          <div className="card-header-row">
            <label>Additional Social Links</label>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setProfile((p) => ({
                  ...p,
                  social_links: [...(p.social_links || []), { label: '', url: '' }],
                }))
              }
            >
              <Plus size={14} />
              <span>Add Link</span>
            </button>
          </div>
          {socialLinks.map((link, idx) => (
            <div key={idx} className="inline-pair-row">
              <input
                type="text"
                placeholder="Platform (e.g. Portfolio)"
                value={link.label}
                onChange={(e) => updateSocial(idx, 'label', e.target.value)}
              />
              <input
                type="url"
                placeholder="https://..."
                value={link.url}
                onChange={(e) => updateSocial(idx, 'url', e.target.value)}
              />
              <button
                type="button"
                className="icon-btn text-danger"
                onClick={() =>
                  setProfile((p) => ({
                    ...p,
                    social_links: socialLinks.filter((_, i) => i !== idx),
                  }))
                }
                aria-label="Remove link"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <div className="form-actions-bar">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => void saveProfile(false)}
          >
            Save Draft
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => void saveProfile()}
          >
            Save Changes
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void saveProfile(true)}
          >
            Publish
          </button>
          {profile.is_published && (
            <button
              type="button"
              className="btn btn-warning"
              disabled={saving}
              onClick={() => void saveProfile(false)}
            >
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
