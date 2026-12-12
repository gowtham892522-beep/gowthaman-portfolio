import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { isValidUrl, mapSupabaseError, parseCommaSeparated } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  deleteStorageFileIfUnused,
  logActivity,
  uploadStorageFile,
} from '../../../services/portfolioService';
import type { Category, Certificate } from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface CertFormState {
  id?: string;
  title: string;
  issuing_organization: string;
  issue_date: string;
  completion_date: string;
  category_id: string;
  description: string;
  skillsText: string;
  credential_id: string;
  credential_url: string;
  pdf_url: string;
  pdf_path: string;
  thumbnail_url: string;
  thumbnail_path: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: CertFormState = {
  title: '',
  issuing_organization: '',
  issue_date: '',
  completion_date: '',
  category_id: '',
  description: '',
  skillsText: '',
  credential_id: '',
  credential_url: '',
  pdf_url: '',
  pdf_path: '',
  thumbnail_url: '',
  thumbnail_path: '',
  display_order: 1,
  is_published: false,
};

export function CertificatesManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Certificate[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CertFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<Certificate | null>(null);
  const [viewTarget, setViewTarget] = useState<Certificate | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [certRows, catRows] = await Promise.all([
        adminFetchTable<Certificate>('certificates', 'display_order', true),
        adminFetchTable<Category>('categories', 'display_order', true),
      ]);
      setItems(certRows);
      setCategories(catRows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const certCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.module_scope === 'certificate' || c.module_scope === 'all')
      ),
    [categories]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        !search.trim() ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        item.issuing_organization.toLowerCase().includes(search.toLowerCase());
      const matchesCat = filterCat === 'all' || item.category_id === filterCat;
      return matchesSearch && matchesCat;
    });
  }, [items, search, filterCat]);

  const openNew = () => {
    setForm({
      ...EMPTY_FORM,
      category_id: certCategories[0]?.id || categories[0]?.id || '',
      display_order: items.length + 1,
    });
    setEditing(true);
  };

  const openEdit = (cert: Certificate) => {
    setForm({
      id: cert.id,
      title: cert.title,
      issuing_organization: cert.issuing_organization,
      issue_date: cert.issue_date || '',
      completion_date: cert.completion_date || '',
      category_id: cert.category_id || '',
      description: cert.description || '',
      skillsText: (cert.skills_acquired || []).join(', '),
      credential_id: cert.credential_id || '',
      credential_url: cert.credential_url || '',
      pdf_url: cert.pdf_url || '',
      pdf_path: cert.pdf_path || '',
      thumbnail_url: cert.thumbnail_url || '',
      thumbnail_path: cert.thumbnail_path || '',
      display_order: cert.display_order,
      is_published: cert.is_published,
    });
    setEditing(true);
  };

  const handlePdfUpload = async (file: File | null) => {
    if (!file || !user?.id) return;
    setUploadingPdf(true);
    try {
      const { publicUrl, path } = await uploadStorageFile('certificates', user.id, file, 'pdf');
      if (form.pdf_path && form.id) {
        await deleteStorageFileIfUnused('certificates', 'certificates', 'pdf_path', form.pdf_path, form.id);
      }
      setForm((f) => ({ ...f, pdf_url: publicUrl, pdf_path: path }));
      await logActivity(user.id, 'upload', 'certificate', `Uploaded certificate PDF: ${file.name}`);
      await notify({
        type: 'success',
        title: 'PDF Uploaded',
        message: 'Certificate uploaded successfully!',
        category: 'certificates',
        persistToDatabase: true,
        userId: user.id,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Upload failed. Please try again.';
      await notify({
        type: 'error',
        title: 'Certificate Upload Failed',
        message: errMsg,
        category: 'certificates',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleThumbnailUpload = async (file: File | null) => {
    if (!file || !user?.id) return;
    setUploadingThumb(true);
    try {
      const { publicUrl, path } = await uploadStorageFile('certificates', user.id, file, 'image');
      if (form.thumbnail_path && form.id) {
        await deleteStorageFileIfUnused('certificates', 'certificates', 'thumbnail_path', form.thumbnail_path, form.id);
      }
      setForm((f) => ({ ...f, thumbnail_url: publicUrl, thumbnail_path: path }));
      await notify({
        type: 'success',
        message: 'Certificate thumbnail uploaded.',
      });
    } catch (err) {
      await notify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Upload failed. Please try again.',
      });
    } finally {
      setUploadingThumb(false);
    }
  };

  const saveCertificate = async (publishOverride?: boolean) => {
    if (!user?.id) return;
    if (!form.title.trim() || !form.issuing_organization.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }
    if (!isValidUrl(form.credential_url)) {
      await notify({ type: 'error', message: 'Please provide a valid verification URL.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      category_id: form.category_id || null,
      title: form.title.trim(),
      issuing_organization: form.issuing_organization.trim(),
      issue_date: form.issue_date || null,
      completion_date: form.completion_date || null,
      description: form.description.trim(),
      skills_acquired: parseCommaSeparated(form.skillsText),
      credential_id: form.credential_id.trim(),
      credential_url: form.credential_url.trim(),
      pdf_url: form.pdf_url,
      pdf_path: form.pdf_path,
      thumbnail_url: form.thumbnail_url,
      thumbnail_path: form.thumbnail_path,
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('certificates', form.id, payload);
        await logActivity(user.id, 'update', 'certificate', `Updated certificate: ${payload.title}`, form.id);
        await notify({
          type: 'success',
          title: publishOverride === true ? 'Certificate Published' : 'Certificate Updated',
          message:
            publishOverride === true
              ? 'Certificate published successfully!'
              : 'Certificate updated successfully!',
          category: 'certificates',
          persistToDatabase: true,
          userId: user.id,
        });
      } else {
        const created = await adminInsertRow<Certificate>('certificates', payload);
        await logActivity(user.id, 'create', 'certificate', `Added certificate: ${payload.title}`, created.id);
        await notify({
          type: 'success',
          title: publishOverride === true ? 'Certificate Published' : 'Certificate Saved',
          message:
            publishOverride === true
              ? 'Certificate published successfully!'
              : 'Certificate uploaded successfully!',
          category: 'certificates',
          persistToDatabase: true,
          userId: user.id,
        });
      }
      setEditing(false);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        title: 'Database Error',
        message: mapSupabaseError(err),
        category: 'certificates',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (cert: Certificate) => {
    if (!user?.id) return;
    const next = !cert.is_published;
    try {
      await adminUpdateRow('certificates', cert.id, { is_published: next });
      await logActivity(
        user.id,
        next ? 'publish' : 'unpublish',
        'certificate',
        `${next ? 'Published' : 'Unpublished'} certificate: ${cert.title}`,
        cert.id
      );
      await notify({
        type: 'success',
        title: next ? 'Certificate Published' : 'Certificate Unpublished',
        message: next ? 'Certificate published successfully!' : 'Certificate updated successfully!',
        category: 'certificates',
        persistToDatabase: true,
        userId: user.id,
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateCert = async (cert: Certificate) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('certificates', {
        user_id: user.id,
        category_id: cert.category_id,
        title: `${cert.title} (Copy)`,
        issuing_organization: cert.issuing_organization,
        issue_date: cert.issue_date,
        completion_date: cert.completion_date,
        description: cert.description,
        skills_acquired: cert.skills_acquired,
        credential_id: cert.credential_id,
        credential_url: cert.credential_url,
        pdf_url: cert.pdf_url,
        pdf_path: '',
        thumbnail_url: cert.thumbnail_url,
        thumbnail_path: '',
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'Certificate duplicated as draft.' });
      await load();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const moveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const current = items[index];
    const swap = items[targetIdx];
    await Promise.all([
      adminUpdateRow('certificates', current.id, { display_order: swap.display_order }),
      adminUpdateRow('certificates', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('certificates', deleteTarget.id);
      await logActivity(user.id, 'delete', 'certificate', `Moved certificate to Trash: ${deleteTarget.title}`, deleteTarget.id);
      await notify({
        type: 'success',
        title: 'Certificate Moved to Trash',
        message: 'Certificate deleted successfully!',
        category: 'certificates',
        persistToDatabase: true,
        userId: user.id,
      });
      setDeleteTarget(null);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Certificates Management</h2>
          <p className="muted">Upload original PDF certificates, thumbnails, and verification metadata.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Upload Certificate</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Certificate' : 'Add New Certificate'}</h3>

          <div className="form-row-2">
            <div className="form-field">
              <label>Certificate Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label>Issuing Organization *</label>
              <input
                type="text"
                value={form.issuing_organization}
                onChange={(e) => setForm((f) => ({ ...f, issuing_organization: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Certificate Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {certCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>Issue Date</label>
              <input
                type="date"
                value={form.issue_date}
                onChange={(e) => setForm((f) => ({ ...f, issue_date: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Completion Date</label>
              <input
                type="date"
                value={form.completion_date}
                onChange={(e) => setForm((f) => ({ ...f, completion_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Credential ID</label>
              <input
                type="text"
                value={form.credential_id}
                onChange={(e) => setForm((f) => ({ ...f, credential_id: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Credential Verification URL</label>
              <input
                type="url"
                value={form.credential_url}
                onChange={(e) => setForm((f) => ({ ...f, credential_url: e.target.value }))}
                placeholder="https://..."
              />
            </div>
            <div className="form-field">
              <label>Display Order</label>
              <input
                type="number"
                min={1}
                value={form.display_order}
                onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="form-field">
            <label>Skills Acquired (comma-separated)</label>
            <input
              type="text"
              value={form.skillsText}
              onChange={(e) => setForm((f) => ({ ...f, skillsText: e.target.value }))}
              placeholder="HR Analytics, Compliance, Payroll"
            />
          </div>

          <div className="form-field">
            <label>Certificate Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Original Certificate PDF (Max 15 MB)</label>
              <div className="doc-upload-bar">
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} />
                  <span>
                    {uploadingPdf
                      ? 'Uploading PDF...'
                      : form.pdf_url
                        ? 'Replace Original PDF'
                        : 'Upload Original PDF'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    disabled={uploadingPdf}
                    onChange={(e) => void handlePdfUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
                {form.pdf_url && (
                  <a
                    href={form.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="doc-chip"
                  >
                    <FileText size={13} />
                    <span>View Uploaded PDF</span>
                  </a>
                )}
              </div>
            </div>

            <div className="form-field">
              <label>Thumbnail / Preview Image (PNG/JPG/WebP, Max 5 MB)</label>
              <div className="doc-upload-bar">
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} />
                  <span>{uploadingThumb ? 'Uploading...' : 'Upload Thumbnail'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    disabled={uploadingThumb}
                    onChange={(e) => void handleThumbnailUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
                {form.thumbnail_url && (
                  <img src={form.thumbnail_url} alt="Certificate preview" className="mini-thumb" />
                )}
              </div>
            </div>
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveCertificate(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveCertificate()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveCertificate(true)}>
              Publish
            </button>
            {form.id && form.is_published && (
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void saveCertificate(false)}>
                Unpublish
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="toolbar-row card">
            <div className="search-box">
              <Search size={15} />
              <input
                type="search"
                placeholder="Search title or organization..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">All Categories</option>
              {certCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="card">Loading certificates...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No certificates uploaded yet.</div>
          ) : (
            <div className="admin-list">
              {filtered.map((cert, idx) => (
                <div key={cert.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge
                        category={cert.category_id ? categoryMap.get(cert.category_id) : null}
                        fallbackLabel="Certifications"
                      />
                      {cert.pdf_url ? (
                        <span className="soft-badge badge-teal">Original PDF Attached</span>
                      ) : (
                        <span className="soft-badge badge-amber">No PDF</span>
                      )}
                      <span className={`status-pill ${cert.is_published ? 'is-published' : 'is-draft'}`}>
                        {cert.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{cert.title}</h3>
                    <p className="muted-sm">
                      {cert.issuing_organization}
                      {cert.issue_date ? ` • Issued ${cert.issue_date}` : ''}
                    </p>
                  </div>
                  <RecordActionsMenu
                    isPublished={cert.is_published}
                    onView={() => setViewTarget(cert)}
                    onEdit={() => openEdit(cert)}
                    onDelete={() => setDeleteTarget(cert)}
                    onTogglePublish={() => void togglePublish(cert)}
                    onDuplicate={() => void duplicateCert(cert)}
                    onMoveUp={() => void moveOrder(idx, -1)}
                    onMoveDown={() => void moveOrder(idx, 1)}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move Certificate to Trash"
        description={`"${deleteTarget?.title}" will be moved to Trash and hidden from the portfolio. You can restore it from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.title || ''}
        subtitle={viewTarget?.issuing_organization || ''}
        fields={[
          { label: 'Issue Date', value: viewTarget?.issue_date },
          { label: 'Completion Date', value: viewTarget?.completion_date },
          { label: 'Credential ID', value: viewTarget?.credential_id },
          { label: 'Verification URL', value: viewTarget?.credential_url },
          { label: 'PDF URL', value: viewTarget?.pdf_url },
          { label: 'Description', value: viewTarget?.description },
          { label: 'Skills Acquired', value: viewTarget?.skills_acquired?.join(', ') },
          { label: 'Status', value: viewTarget?.is_published ? 'Published' : 'Draft' },
        ]}
        onClose={() => setViewTarget(null)}
        onEdit={() => {
          if (viewTarget) {
            const target = viewTarget;
            setViewTarget(null);
            openEdit(target);
          }
        }}
      />
    </div>
  );
}
