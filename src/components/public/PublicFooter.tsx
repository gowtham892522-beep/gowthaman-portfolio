import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import type { SiteSettings } from '../../types/portfolio';

interface PublicFooterProps {
  ownerName: string;
  siteSettings: SiteSettings | null;
}

export function PublicFooter({ ownerName, siteSettings }: PublicFooterProps) {
  const footerText =
    siteSettings?.footer_text || `© ${new Date().getFullYear()} ${ownerName || 'Gowthaman D'}. All rights reserved.`;

  return (
    <footer className="pub-footer">
      <div className="container pub-footer-inner">
        <div>
          <strong>{ownerName || 'Gowthaman D'}</strong>
          <p className="muted-sm">{footerText}</p>
          <p className="muted-sm" style={{ fontSize: '0.76rem', marginTop: '0.2rem' }}>
            Privacy Notice: Anonymous section visit counts are logged without personal tracking or cookies.
          </p>
        </div>
        <div className="pub-footer-links">
          <a href="#home">Home</a>
          <a href="#experience">Experience</a>
          <a href="#certificates">Certificates</a>
          <a href="#contact">Contact</a>
          <Link to="/admin" className="footer-admin-link">
            <Lock size={12} aria-hidden="true" />
            <span>Admin</span>
          </Link>
        </div>
      </div>
    </footer>
  );
}
