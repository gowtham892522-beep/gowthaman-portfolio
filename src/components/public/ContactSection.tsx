import { useState, type FormEvent } from 'react';
import { Linkedin, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { isValidEmail } from '../../lib/validation';
import { submitContactMessage } from '../../services/portfolioService';
import type { Profile, SiteSettings } from '../../types/portfolio';

interface ContactSectionProps {
  profile: Profile | null;
  siteSettings: SiteSettings | null;
}

export function ContactSection({ profile, siteSettings }: ContactSectionProps) {
  const { notify } = useNotifications();
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const showForm = siteSettings?.show_contact_form ?? true;
  const contactEmail = siteSettings?.contact_email || profile?.email || '';
  const contactPhone = siteSettings?.phone || profile?.phone || '';
  const contactLocation = siteSettings?.location || profile?.location || '';
  const contactLinkedin = siteSettings?.linkedin_url || profile?.linkedin_url || '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !senderEmail.trim() || !subject.trim() || !message.trim()) {
      await notify({
        type: 'warning',
        message: 'Please complete all required fields.',
      });
      return;
    }
    if (!isValidEmail(senderEmail)) {
      await notify({
        type: 'error',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    setSending(true);
    try {
      await submitContactMessage({
        sender_name: senderName,
        sender_email: senderEmail,
        subject,
        message,
        owner_user_id: profile?.user_id,
      });
      setSent(true);
      setSenderName('');
      setSenderEmail('');
      setSubject('');
      setMessage('');
      await notify({
        type: 'success',
        title: 'Message Sent',
        message: `Your message has been delivered to ${profile?.full_name || 'Gowthaman D'}.`,
      });
    } catch (err) {
      await notify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to send message right now.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="contact" className="pub-section">
      <div className="container">
        <div className="section-heading">
          <span className="section-eyebrow">Get In Touch</span>
          <h2>Contact {profile?.full_name || 'Gowthaman D'}</h2>
          <p className="muted">
            Recruiters and hiring teams can reach out directly—no login or account required.
          </p>
        </div>

        <div className="contact-grid">
          <div className="card contact-info-card">
            <h3>Direct Contact Details</h3>
            <div className="contact-details-list">
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="contact-detail-row">
                  <span className="contact-icon-box">
                    <Mail size={18} />
                  </span>
                  <div>
                    <span className="muted-sm">Email</span>
                    <strong>{contactEmail}</strong>
                  </div>
                </a>
              )}
              {contactPhone && (
                <a href={`tel:${contactPhone}`} className="contact-detail-row">
                  <span className="contact-icon-box">
                    <Phone size={18} />
                  </span>
                  <div>
                    <span className="muted-sm">Phone</span>
                    <strong>{contactPhone}</strong>
                  </div>
                </a>
              )}
              {contactLocation && (
                <div className="contact-detail-row">
                  <span className="contact-icon-box">
                    <MapPin size={18} />
                  </span>
                  <div>
                    <span className="muted-sm">Location</span>
                    <strong>{contactLocation}</strong>
                  </div>
                </div>
              )}
              {contactLinkedin && (
                <a
                  href={contactLinkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="contact-detail-row"
                >
                  <span className="contact-icon-box">
                    <Linkedin size={18} />
                  </span>
                  <div>
                    <span className="muted-sm">LinkedIn</span>
                    <strong>Connect on LinkedIn</strong>
                  </div>
                </a>
              )}
            </div>
          </div>

          {showForm && (
            <form className="card contact-form-card" onSubmit={handleSubmit} noValidate>
              <h3>Send a Message</h3>
              {sent && (
                <div className="inline-banner banner-success">
                  Thank you! Your inquiry has been received.
                </div>
              )}
              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="contact-name">Your Name *</label>
                  <input
                    id="contact-name"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="e.g. Priya Sharma (HR)"
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="contact-email">Work Email *</label>
                  <input
                    id="contact-email"
                    type="email"
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="hr@company.com"
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="contact-subject">Subject *</label>
                <input
                  id="contact-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Interview Opportunity / Role Inquiry"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="contact-message">Message *</label>
                <textarea
                  id="contact-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share role details or preferred interview schedule..."
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={sending}>
                <Send size={15} aria-hidden="true" />
                <span>{sending ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
