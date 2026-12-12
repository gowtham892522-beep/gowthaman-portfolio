import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { formatDateRange, mapSupabaseError, parseCommaSeparated, parseLines } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  deleteStorageFile,
  logActivity,
  uploadStorageFile,
} from '../../../services/portfolioService';
import {
  EMPLOYMENT_TYPES,
  type Category,
  type EmploymentType,
  type Experience,
  type SupportingDocument,
} from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface ExpFormState {
  id?: string;
  title: string;
  company_name: string;
  company_description: string;
  category_id: string;
  employment_type: EmploymentType;
  location: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  description: string;
  responsibilitiesText: string;
  achievementsText: string;
  skillsText: string;
  supporting_documents: SupportingDocument[];
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: ExpFormState = {
  title: '',
  company_name: '',
  company_description: '',
  category_id: '',
  employment_type: 'Full-time',
  location: '',
  start_date: '',
  end_date: '',
  is_current: false,
  description: '',
  responsibilitiesText: '',
  achievementsText: '',
  skillsText: '',
  supporting_documents: [],
  display_order: 1,
  is_published: false,
};

export function ExperienceManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Experience[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ExpFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<Experience | null>(null);
  const [viewTarget, setViewTarget] = useState<Experience | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [expRows, catRows] = await Promise.all([
        adminFetchTable<Experience>('experiences', 'display_order', true),
        adminFetchTable<Category>('categories', 'display_order', true),
      ]);
      setItems(expRows);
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

  const expCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.module_scope === 'experience' || c.module_scope === 'all')
      ),
    [categories]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        !search.trim() ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        item.company_name.toLowerCase().includes(search.toLowerCase());
      const matchesCat = filterCat === 'all' || item.category_id === filterCat;
      return matchesSearch && matchesCat;
    });
  }, [items, search, filterCat]);

  const openNew = () => {
    const defaultCat = expCategories[0]?.id || categories[0]?.id || '';
    setForm({
      ...EMPTY_FORM,
      category_id: defaultCat,
      display_order: items.length + 1,
    });
    setEditing(true);
  };

  const openEdit = (exp: Experience) => {
    setForm({
      id: exp.id,
      title: exp.title,
      company_name: exp.company_name,
      company_description: exp.company_description || '',
      category_id: exp.category_id || '',
      employment_type: exp.employment_type,
      location: exp.location || '',
      start_date: exp.start_date || '',
      end_date: exp.end_date || '',
      is_current: exp.is_current,
      description: exp.description || '',
      responsibilitiesText: (exp.responsibilities || []).join('\n'),
      achievementsText: (exp.achievements || []).join('\n'),
      skillsText: (exp.skills_used || []).join(', '),
      supporting_documents: exp.supporting_documents || [],
      display_order: exp.display_order,
      is_published: exp.is_published,
    });
    setEditing(true);
  };

  const handleUploadSupportingDoc = async (file: File | null) => {
    if (!file || !user?.id) return;
    setUploadingDoc(true);
    try {
      const { publicUrl, path } = await uploadStorageFile('documents', user.id, file, 'document');
      setForm((f) => ({
        ...f,
        supporting_documents: [
          ...f.supporting_documents,
          { name: file.name, url: publicUrl, path },
        ],
      }));
      await notify({ type: 'success', message: 'Supporting document uploaded.' });
    } catch (err) {
      await notify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Upload failed. Please try again.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const saveExperience = async (publishOverride?: boolean) => {
    if (!user?.id) return;
    if (!form.title.trim() || !form.company_name.trim() || !form.start_date) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      category_id: form.category_id || null,
      title: form.title.trim(),
      company_name: form.company_name.trim(),
      company_description: form.company_description.trim(),
      employment_type: form.employment_type,
      location: form.location.trim(),
      start_date: form.start_date,
      end_date: form.is_current ? null : form.end_date || null,
      is_current: form.is_current,
      description: form.description.trim(),
      responsibilities: parseLines(form.responsibilitiesText),
      achievements: parseLines(form.achievementsText),
      skills_used: parseCommaSeparated(form.skillsText),
      supporting_documents: form.supporting_documents,
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('experiences', form.id, payload);
        await logActivity(user.id, 'update', 'experience', `Updated experience: ${payload.title}`, form.id);
        await notify({
          type: 'success',
          title: 'Experience Updated',
          message: 'Experience updated successfully!',
          category: 'experience',
          persistToDatabase: true,
          userId: user.id,
        });
      } else {
        const created = await adminInsertRow<Experience>('experiences', payload);
        await logActivity(user.id, 'create', 'experience', `Added experience: ${payload.title}`, created.id);
        await notify({
          type: 'success',
          title: 'Experience Added',
          message: 'New experience added successfully!',
          category: 'experience',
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
        title: 'Save Failed',
        message: mapSupabaseError(err),
        category: 'experience',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (exp: Experience) => {
    if (!user?.id) return;
    const next = !exp.is_published;
    try {
      await adminUpdateRow('experiences', exp.id, { is_published: next });
      await logActivity(user.id, next ? 'publish' : 'unpublish', 'experience', `${next ? 'Published' : 'Unpublished'} ${exp.title}`, exp.id);
      await notify({
        type: 'success',
        title: next ? 'Experience Published' : 'Experience Unpublished',
        message: 'Experience updated successfully!',
        category: 'experience',
        persistToDatabase: true,
        userId: user.id,
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateExperience = async (exp: Experience) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('experiences', {
        user_id: user.id,
        category_id: exp.category_id,
        title: `${exp.title} (Copy)`,
        company_name: exp.company_name,
        company_description: exp.company_description,
        employment_type: exp.employment_type,
        location: exp.location,
        start_date: exp.start_date,
        end_date: exp.end_date,
        is_current: exp.is_current,
        description: exp.description,
        responsibilities: exp.responsibilities,
        achievements: exp.achievements,
        skills_used: exp.skills_used,
        supporting_documents: exp.supporting_documents,
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'New experience added successfully!' });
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
      adminUpdateRow('experiences', current.id, { display_order: swap.display_order }),
      adminUpdateRow('experiences', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('experiences', deleteTarget.id);
      await logActivity(user.id, 'delete', 'experience', `Moved experience to Trash: ${deleteTarget.title}`, deleteTarget.id);
      await notify({
        type: 'success',
        title: 'Experience Moved to Trash',
        message: 'Experience deleted successfully!',
        category: 'experience',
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
          <h2>Experience Management</h2>
          <p className="muted">Add, edit, reorder, duplicate, and publish work experiences.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Add Experience</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Experience' : 'Add New Experience'}</h3>

          <div className="form-row-2">
            <div className="form-field">
              <label>Experience Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. HR – Human Resource Management"
                required
              />
            </div>
            <div className="form-field">
              <label>Company / Organisation *</label>
              <input
                type="text"
                value={form.company_name}
                onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
                placeholder="e.g. Recilens Corporation Pvt."
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label>Company Description</label>
            <input
              type="text"
              value={form.company_description}
              onChange={(e) => setForm((f) => ({ ...f, company_description: e.target.value }))}
              placeholder="Brief overview of the organisation..."
            />
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Experience Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {expCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>Employment Type</label>
              <select
                value={form.employment_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, employment_type: e.target.value as EmploymentType }))
                }
              >
                {EMPLOYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Chennai, India / Remote"
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Start Date *</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label>End Date</label>
              <input
                type="date"
                value={form.end_date}
                disabled={form.is_current}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </div>
            <div className="form-field checkbox-align">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={form.is_current}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      is_current: e.target.checked,
                      end_date: e.target.checked ? '' : f.end_date,
                    }))
                  }
                />
                <span>Currently Working Here</span>
              </label>
            </div>
          </div>

          <div className="form-field">
            <label>Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Role summary and scope..."
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Responsibilities (one per line)</label>
              <textarea
                rows={4}
                value={form.responsibilitiesText}
                onChange={(e) => setForm((f) => ({ ...f, responsibilitiesText: e.target.value }))}
                placeholder="Coordinate interview pipelines&#10;Manage onboarding workflows"
              />
            </div>
            <div className="form-field">
              <label>Achievements (one per line)</label>
              <textarea
                rows={4}
                value={form.achievementsText}
                onChange={(e) => setForm((f) => ({ ...f, achievementsText: e.target.value }))}
                placeholder="Reduced scheduling turnaround by 30%"
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Skills / Technologies Used (comma-separated)</label>
              <input
                type="text"
                value={form.skillsText}
                onChange={(e) => setForm((f) => ({ ...f, skillsText: e.target.value }))}
                placeholder="HR Operations, Recruitment, Excel"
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
            <label>Supporting Documents (PDF / Image)</label>
            <div className="doc-upload-bar">
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />
                <span>{uploadingDoc ? 'Uploading...' : 'Attach Document'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  hidden
                  disabled={uploadingDoc}
                  onChange={(e) => void handleUploadSupportingDoc(e.target.files?.[0] ?? null)}
                />
              </label>
              {form.supporting_documents.map((doc, idx) => (
                <span key={idx} className="doc-chip">
                  <FileText size={13} />
                  <span>{doc.name}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={async () => {
                      await deleteStorageFile('documents', doc.path);
                      setForm((f) => ({
                        ...f,
                        supporting_documents: f.supporting_documents.filter((_, i) => i !== idx),
                      }));
                    }}
                    aria-label="Remove document"
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveExperience(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveExperience()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveExperience(true)}>
              Publish
            </button>
            {form.id && form.is_published && (
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void saveExperience(false)}>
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
                placeholder="Search title or company..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">All Categories</option>
              {expCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="card">Loading experiences...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No experience records found.</div>
          ) : (
            <div className="admin-list">
              {filtered.map((exp, idx) => (
                <div key={exp.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge
                        category={exp.category_id ? categoryMap.get(exp.category_id) : null}
                        fallbackLabel="Experience"
                      />
                      <span className="soft-badge">{exp.employment_type}</span>
                      <span className={`status-pill ${exp.is_published ? 'is-published' : 'is-draft'}`}>
                        {exp.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{exp.title}</h3>
                    <p className="muted-sm">
                      {exp.company_name} • {formatDateRange(exp.start_date, exp.end_date, exp.is_current)}
                    </p>
                  </div>

                  <RecordActionsMenu
                    isPublished={exp.is_published}
                    onView={() => setViewTarget(exp)}
                    onEdit={() => openEdit(exp)}
                    onDelete={() => setDeleteTarget(exp)}
                    onTogglePublish={() => void togglePublish(exp)}
                    onDuplicate={() => void duplicateExperience(exp)}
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
        title="Move Experience to Trash"
        description={`"${deleteTarget?.title}" at "${deleteTarget?.company_name}" will be moved to Trash and hidden from the portfolio. You can restore it from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.title || ''}
        subtitle={`${viewTarget?.company_name || ''} • ${viewTarget?.employment_type || ''}`}
        fields={[
          { label: 'Duration', value: viewTarget ? formatDateRange(viewTarget.start_date, viewTarget.end_date, viewTarget.is_current) : '' },
          { label: 'Location', value: viewTarget?.location },
          { label: 'Status', value: viewTarget?.is_published ? 'Published' : 'Draft' },
          { label: 'Description', value: viewTarget?.description },
          { label: 'Responsibilities', value: viewTarget?.responsibilities },
          { label: 'Achievements', value: viewTarget?.achievements },
          { label: 'Skills Used', value: viewTarget?.skills_used?.join(', ') },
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
