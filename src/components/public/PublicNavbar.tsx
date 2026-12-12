import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Lock, Menu, X } from 'lucide-react';

interface PublicNavbarProps {
  ownerName: string;
  showResumeButton?: boolean;
  onDownloadResume: () => void;
  downloadingResume: boolean;
}

const NAV_ITEMS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Experience', href: '#experience' },
  { label: 'Skills', href: '#skills' },
  { label: 'Education', href: '#education' },
  { label: 'Projects', href: '#projects' },
  { label: 'Certificates', href: '#certificates' },
  { label: 'Contact', href: '#contact' },
];

export function PublicNavbar({
  ownerName,
  showResumeButton = true,
  onDownloadResume,
  downloadingResume,
}: PublicNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="pub-navbar">
      <div className="container pub-navbar-inner">
        <a href="#home" className="pub-brand">
          <span className="pub-brand-name">{ownerName || 'Gowthaman D'}</span>
        </a>

        <nav className="pub-nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href} className="pub-nav-link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="pub-nav-actions">
          {showResumeButton && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onDownloadResume}
              disabled={downloadingResume}
            >
              <Download size={15} aria-hidden="true" />
              <span>{downloadingResume ? 'Preparing...' : 'Download Resume'}</span>
            </button>
          )}

          <Link to="/admin" className="admin-entry-link" title="Portfolio Owner Admin Portal">
            <Lock size={13} aria-hidden="true" />
            <span>Admin</span>
          </Link>

          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="pub-mobile-drawer">
          <nav className="pub-mobile-nav" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="pub-mobile-link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </a>
            ))}
            <div className="pub-mobile-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setMobileOpen(false);
                  onDownloadResume();
                }}
                disabled={downloadingResume}
              >
                <Download size={15} />
                <span>Download Resume</span>
              </button>
              <Link
                to="/admin"
                className="btn btn-secondary"
                onClick={() => setMobileOpen(false)}
              >
                <Lock size={15} />
                <span>Admin Portal</span>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
