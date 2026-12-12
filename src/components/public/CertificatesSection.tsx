import { useMemo, useState } from 'react';
import { Award, Calendar, Download, ExternalLink, Eye, ShieldCheck } from 'lucide-react';
import { formatMonthYear } from '../../lib/validation';
import type { Category, Certificate } from '../../types/portfolio';
import { CategoryBadge } from '../common/CategoryBadge';
import { PdfFirstPagePreview } from '../common/PdfFirstPagePreview';

interface CertificatesSectionProps {
  certificates: Certificate[];
  categories: Category[];
  onViewCertificate: (cert: Certificate) => void;
  onDownloadCertificate: (cert: Certificate) => void;
  activeCertActionId: string | null;
}

export function CertificatesSection({
  certificates,
  categories,
  onViewCertificate,
  onDownloadCertificate,
  activeCertActionId,
}: CertificatesSectionProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const usedCategories = useMemo(() => {
    const ids = new Set(certificates.map((c) => c.category_id).filter(Boolean));
    return categories.filter((c) => ids.has(c.id));
  }, [certificates, categories]);

  const filtered = useMemo(() => {
    if (selectedCategoryId === 'all') return certificates;
    return certificates.filter((c) => c.category_id === selectedCategoryId);
  }, [certificates, selectedCategoryId]);

  if (certificates.length === 0) return null;

  return (
    <section id="certificates" className="pub-section">
      <div className="container">
        <div className="section-heading-row">
          <div className="section-heading">
            <span className="section-eyebrow">Verified Credentials</span>
            <h2>Certificates & Licenses</h2>
          </div>

          {usedCategories.length > 1 && (
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${selectedCategoryId === 'all' ? 'is-active' : ''}`}
                onClick={() => setSelectedCategoryId('all')}
              >
                All ({certificates.length})
              </button>
              {usedCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-pill ${selectedCategoryId === cat.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategoryId(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cards-grid-3">
          {filtered.map((cert) => {
            const cat = cert.category_id ? categoryMap.get(cert.category_id) : undefined;
            const issued = formatMonthYear(cert.issue_date);
            const completed = formatMonthYear(cert.completion_date);
            const isBusy = activeCertActionId === cert.id;

            return (
              <article key={cert.id} className="card cert-card">
                <div className="cert-preview">
                  {cert.thumbnail_url ? (
                    <img
                      src={cert.thumbnail_url}
                      alt={`${cert.title} preview`}
                      className="cert-thumb-img"
                    />
                  ) : (
                    <PdfFirstPagePreview pdfUrl={cert.pdf_url} title={cert.title} />
                  )}
                </div>

                <div className="cert-body">
                  <div className="cert-top-row">
                    <CategoryBadge category={cat} fallbackLabel="Certifications" />
                    {cert.credential_id && (
                      <span className="cert-id-chip" title="Credential ID">
                        <ShieldCheck size={12} aria-hidden="true" />
                        <span>{cert.credential_id}</span>
                      </span>
                    )}
                  </div>

                  <h3>{cert.title}</h3>
                  <div className="cert-issuer">
                    <Award size={14} aria-hidden="true" />
                    <span>{cert.issuing_organization}</span>
                  </div>

                  {(issued || completed) && (
                    <div className="cert-dates">
                      <Calendar size={13} aria-hidden="true" />
                      <span>
                        {issued ? `Issued: ${issued}` : ''}
                        {issued && completed ? ' • ' : ''}
                        {completed ? `Completed: ${completed}` : ''}
                      </span>
                    </div>
                  )}

                  {cert.description && <p className="card-prose">{cert.description}</p>}

                  {cert.skills_acquired.length > 0 && (
                    <div className="tag-row">
                      {cert.skills_acquired.map((sk, idx) => (
                        <span key={idx} className="tech-tag">
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="cert-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onViewCertificate(cert)}
                      disabled={isBusy}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>{isBusy ? 'Opening certificate...' : 'View Certificate'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onDownloadCertificate(cert)}
                      disabled={isBusy}
                    >
                      <Download size={14} aria-hidden="true" />
                      <span>Download PDF</span>
                    </button>

                    {cert.credential_url && (
                      <a
                        href={cert.credential_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                        title="Verify Credential Online"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        <span>Verify</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
