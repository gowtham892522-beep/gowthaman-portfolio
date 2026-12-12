import { useCallback, useEffect, useState } from 'react';
import { Check, Mail, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { isValidEmail, isValidUrl, mapSupabaseError, parseCommaSeparated } from '../../../lib/validation';
import {
  adminDeleteMessage,
  adminFetchMessages,
  adminFetchTable,
  adminInsertRow,
  adminMarkMessageRead,
  adminUpdateRow,
  logActivity,
} from '../../../services/portfolioService';
import type { ContactSubmission, SiteSettings, SocialLinkItem } from '../../../types/portfolio';
import { ConfirmDialog } from '../../common/ConfirmDialog';

export function SiteSettingsManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [settingsId, setSettingsId] = useState<string | undefined>();
  const [siteTitle, setSiteTitle] = useState('Gowthaman D | Professional Portfolio');
  const [seoDescription, setSeoDescription] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [location, setLocation] = useState('');
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
  const [showContactForm, setShowContactForm] = useState(true);
  const [showCategoryDirectory, setShowCategoryDirectory] = useState(true);
  const [showResumeButton, setShowResumeButton] = useState(true);
  const [footerText, setFooterText] = useState('© Gowthaman D. All rights reserved.');
  const [messages, setMessages] = useState<ContactSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactSubmission | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, msgRows] = await Promise.all([
        adminFetchTable<SiteSettings>('site_settings', 'updated_at', false),
        adminFetchMessages(),
      ]);
      if (rows[0]) {
        const s = rows[0];
        setSettingsId(s.id);
        setSiteTitle(s.site_title);
        setSeoDescription(s.seo_description || '');
        setKeywordsText((s.seo_keywords || []).join(', '));
        setOgImageUrl(s.og_image_url || '');
        setContactEmail(s.contact_email || '');
        setPhone(s.phone || '');
        setLinkedinUrl(s.linkedin_url || '');
        setLocation(s.location || '');
        setSocialLinks(s.social_links || []);
        setShowContactForm(s.show_contact_form);
        setShowCategoryDirectory(s.show_category_directory ?? true);
        setShowResumeButton(s.show_resume_button ?? true);
        setFooterText(s.footer_text || '');
      }
      setMessages(msgRows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveSettings = async () => {
    if (!user?.id || saving) return;
    if (!siteTitle.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }
    if (contactEmail && !isValidEmail(contactEmail)) {
      await notify({ type: 'error', message: 'Please enter a valid contact email.' });
      return;
    }
    if (!isValidUrl(ogImageUrl) || !isValidUrl(linkedinUrl)) {
      await notify({ type: 'error', message: 'Please enter valid URLs starting with https:// or http://.' });
      return;
    }

    setSaving(true);
    const payload = {
      user_id: user.id,
      site_title: siteTitle.trim(),
      seo_description: seoDescription.trim(),
      seo_keywords: parseCommaSeparated(keywordsText),
      og_image_url: ogImageUrl.trim(),
      contact_email: contactEmail.trim(),
      phone: phone.trim(),
      linkedin_url: linkedinUrl.trim(),
      location: location.trim(),
      social_links: socialLinks.filter((l) => l.label.trim() && l.url.trim()),
      show_contact_form: showContactForm,
      show_category_directory: showCategoryDirectory,
      show_resume_button: showResumeButton,
      footer_text: footerText.trim(),
    };

    try {
      if (settingsId) {
        await adminUpdateRow('site_settings', settingsId, payload);
      } else {
        const created = await adminInsertRow<SiteSettings>('site_settings', payload);
        setSettingsId(created.id);
      }
      await logActivity(user.id, 'update', 'site_settings', 'Updated Contact, SEO & Website settings');
      await notify({
        type: 'success',
        title: 'Settings Saved',
        message: 'Website settings updated successfully!',
        category: 'settings',
        persistToDatabase: true,
        userId: user.id,
      });
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card">Loading website settings...</div>;

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Contact &amp; Website Settings</h2>
          <p className="muted">
            Manage SEO metadata, public contact details, social links, footer, and display controls.
          </p>
        </div>
      </div>

      <div className="card form-card">
        <h3>SEO, Contact &amp; Public Display Settings</h3>
        <div className="form-row-2">
          <div className="form-field">
            <label>Website Title *</label>
            <input
              type="text"
              value={siteTitle}
              onChange={(e) => setSiteTitle(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Public Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="form-field">
            <label>Public Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 89225 24141"
            />
          </div>
          <div className="form-field">
            <label>LinkedIn URL</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/..."
            />
          </div>
          <div className="form-field">
            <label>Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Tamil Nadu, India"
            />
          </div>
        </div>

        <div className="form-field">
          <label>SEO Meta Description</label>
          <textarea
            rows={2}
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
          />
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <label>SEO Keywords (comma-separated)</label>
            <input
              type="text"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Open Graph Image URL</label>
            <input
              type="url"
              value={ogImageUrl}
              onChange={(e) => setOgImageUrl(e.target.value)}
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
              onClick={() => setSocialLinks((prev) => [...prev, { label: '', url: '' }])}
            >
              <Plus size={14} /> Add Link
            </button>
          </div>
          {socialLinks.map((link, idx) => (
            <div key={idx} className="inline-pair-row">
              <input
                type="text"
                placeholder="Label"
                value={link.label}
                onChange={(e) =>
                  setSocialLinks((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                  )
                }
              />
              <input
                type="url"
                placeholder="https://..."
                value={link.url}
                onChange={(e) =>
                  setSocialLinks((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item))
                  )
                }
              />
              <button
                type="button"
                className="icon-btn text-danger"
                onClick={() => setSocialLinks((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="form-field">
          <label>Footer Text</label>
          <input
            type="text"
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
          />
        </div>

        <div className="form-row-3">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showContactForm}
              onChange={(e) => setShowContactForm(e.target.checked)}
            />
            <span>Enable Public Contact Form</span>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showCategoryDirectory}
              onChange={(e) => setShowCategoryDirectory(e.target.checked)}
            />
            <span>Show Public Category Bar</span>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showResumeButton}
              onChange={(e) => setShowResumeButton(e.target.checked)}
            />
            <span>Show Download Resume Button</span>
          </label>
        </div>

        <div className="form-actions-bar">
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveSettings()}>
            {saving ? 'Saving...' : 'Save & Publish Settings'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Cancel
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: '1.25rem' }}>
        <div className="card-header-row">
          <div className="card-title-icon">
            <Mail size={18} />
            <h3>Recent Contact Enquiries ({messages.length})</h3>
          </div>
        </div>
        {messages.length === 0 ? (
          <p className="muted-sm">No incoming messages yet.</p>
        ) : (
          <div className="admin-list">
            {messages.slice(0, 5).map((msg) => (
              <div key={msg.id} className={`card admin-item-card ${msg.read_status === 'unread' ? 'is-unread' : ''}`}>
                <div className="admin-item-main">
                  <div className="admin-item-badges">
                    <span className={`status-pill ${msg.read_status === 'unread' ? 'is-published' : 'is-draft'}`}>
                      {msg.read_status === 'unread' ? 'New' : 'Read'}
                    </span>
                    <span className="muted-sm">{new Date(msg.submitted_at).toLocaleString()}</span>
                  </div>
                  <h3>{msg.subject}</h3>
                  <p className="muted-sm">
                    From: {msg.sender_name} ({msg.sender_email})
                  </p>
                </div>
                <div className="admin-item-actions">
                  {msg.read_status === 'unread' && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={async () => {
                        await adminMarkMessageRead(msg.id, true);
                        await load();
                      }}
                      title="Mark read"
                    >
                      <Check size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn text-danger"
                    onClick={() => setDeleteTarget(msg)}
                    title="Delete message"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Contact Message"
        description={`Delete enquiry "${deleteTarget?.subject}"?`}
        onConfirm={async () => {
          if (deleteTarget) {
            await adminDeleteMessage(deleteTarget.id);
            setDeleteTarget(null);
            await load();
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
