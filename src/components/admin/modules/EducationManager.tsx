import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  logActivity,
} from '../../../services/portfolioService';
import type { Category, Education } from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';
import { formatEducationCgpa } from '../../public/EducationSection';

interface EduFormState {
  id?: string;
  degree: string;
  institution: string;
  university: string;
  location: string;
  start_year: number;
  end_year: string;
  grade: string;
  cgpa_label: string;
  current_semester: string;
  description: string;
  status: Education['status'];
  category_id: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: EduFormState = {
  degree: '',
  institution: '',
  university: '',
  location: '',
  start_year: new Date().getFullYear() - 3,
  end_year: String(new Date().getFullYear()),
  grade: '',
  cgpa_label: 'Overall CGPA',
  current_semester: '',
  description: '',
  status: 'Completed',
  category_id: '',
  display_order: 1,
  is_published: false,
};

export function EducationManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Education[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EduFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Education | null>(null);
  const [viewTarget, setViewTarget] = useState<Education | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [eduRows, catRows] = await Promise.all([
        adminFetchTable<Education>('education', 'display_order', true),
        adminFetchTable<Category>('categories', 'display_order', true),
      ]);
      setItems(eduRows);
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

  const eduCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.module_scope === 'education' || c.module_scope === 'all')
      ),
    [categories]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter(
      (i) => i.degree.toLowerCase().includes(q) || i.institution.toLowerCase().includes(q)
    );
  }, [items, search]);

  const openNew = () => {
    setForm({
      ...EMPTY_FORM,
      category_id: eduCategories[0]?.id || categories[0]?.id || '',
      display_order: items.length + 1,
    });
    setEditing(true);
  };

  const openEdit = (edu: Education) => {
    setForm({
      id: edu.id,
      degree: edu.degree,
      institution: edu.institution,
      university: edu.university || '',
      location: edu.location || '',
      start_year: edu.start_year,
      end_year: edu.end_year ? String(edu.end_year) : '',
      grade: edu.grade || '',
      cgpa_label: edu.cgpa_label || 'Overall CGPA',
      current_semester: edu.current_semester || '',
      description: edu.description || '',
      status: edu.status,
      category_id: edu.category_id || '',
      display_order: edu.display_order,
      is_published: edu.is_published,
    });
    setEditing(true);
  };

  const saveEducation = async (publishOverride?: boolean) => {
    if (!user?.id) return;
    if (!form.degree.trim() || !form.institution.trim() || !form.start_year) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      category_id: form.category_id || null,
      degree: form.degree.trim(),
      institution: form.institution.trim(),
      university: form.university.trim(),
      location: form.location.trim(),
      start_year: Number(form.start_year),
      end_year: form.end_year ? Number(form.end_year) : null,
      grade: form.grade.trim(),
      cgpa_label: form.cgpa_label.trim(),
      current_semester: form.current_semester.trim(),
      description: form.description.trim(),
      status: form.status,
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('education', form.id, payload);
        await logActivity(user.id, 'update', 'education', `Updated education: ${payload.degree}`, form.id);
        await notify({ type: 'success', message: 'Education updated successfully!' });
      } else {
        const created = await adminInsertRow<Education>('education', payload);
        await logActivity(user.id, 'create', 'education', `Added education: ${payload.degree}`, created.id);
        await notify({ type: 'success', message: 'Education record added successfully!' });
      }
      setEditing(false);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (edu: Education) => {
    const next = !edu.is_published;
    try {
      await adminUpdateRow('education', edu.id, { is_published: next });
      await notify({
        type: 'success',
        message: next ? 'Education published successfully!' : 'Education moved to draft.',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateEdu = async (edu: Education) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('education', {
        user_id: user.id,
        category_id: edu.category_id,
        degree: `${edu.degree} (Copy)`,
        institution: edu.institution,
        university: edu.university,
        location: edu.location,
        start_year: edu.start_year,
        end_year: edu.end_year,
        grade: edu.grade,
        cgpa_label: edu.cgpa_label,
        current_semester: edu.current_semester,
        description: edu.description,
        status: edu.status,
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'Education record duplicated.' });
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
      adminUpdateRow('education', current.id, { display_order: swap.display_order }),
      adminUpdateRow('education', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('education', deleteTarget.id);
      await logActivity(user.id, 'delete', 'education', `Moved education to Trash: ${deleteTarget.degree}`, deleteTarget.id);
      await notify({ type: 'success', message: 'Education record moved to Trash!' });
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
          <h2>Education Management</h2>
          <p className="muted">Manage academic degrees, institutions, grades, and status.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Add Education</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Education' : 'Add Education'}</h3>
          <div className="form-row-2">
            <div className="form-field">
              <label>Degree / Course *</label>
              <input
                type="text"
                value={form.degree}
                onChange={(e) => setForm((f) => ({ ...f, degree: e.target.value }))}
                placeholder="e.g. MBA Human Resource Management"
                required
              />
            </div>
            <div className="form-field">
              <label>Institution *</label>
              <input
                type="text"
                value={form.institution}
                onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>University / Board</label>
              <input
                type="text"
                value={form.university}
                onChange={(e) => setForm((f) => ({ ...f, university: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {eduCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-4">
            <div className="form-field">
              <label>Start Year *</label>
              <input
                type="number"
                min={1970}
                max={2050}
                value={form.start_year}
                onChange={(e) => setForm((f) => ({ ...f, start_year: Number(e.target.value) }))}
                required
              />
            </div>
            <div className="form-field">
              <label>End Year</label>
              <input
                type="number"
                min={1970}
                max={2050}
                value={form.end_year}
                onChange={(e) => setForm((f) => ({ ...f, end_year: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>CGPA / Percentage</label>
              <input
                type="text"
                value={form.grade}
                onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                placeholder="e.g. 8.0 or 6.2"
              />
            </div>
            <div className="form-field">
              <label>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as Education['status'] }))}
              >
                <option value="Completed">Completed</option>
                <option value="Pursuing">Pursuing</option>
                <option value="Expected">Expected</option>
                <option value="Discontinued">Discontinued</option>
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>CGPA Description / Label</label>
              <input
                type="text"
                value={form.cgpa_label}
                onChange={(e) => setForm((f) => ({ ...f, cgpa_label: e.target.value }))}
                placeholder="e.g. Current CGPA or Overall CGPA"
              />
            </div>
            <div className="form-field">
              <label>Current Semester (if pursuing)</label>
              <input
                type="text"
                value={form.current_semester}
                onChange={(e) => setForm((f) => ({ ...f, current_semester: e.target.value }))}
                placeholder="e.g. Second Semester"
              />
            </div>
          </div>

          <div className="form-field">
            <label>Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveEducation(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveEducation()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveEducation(true)}>
              Publish
            </button>
            {form.id && form.is_published && (
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void saveEducation(false)}>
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
                placeholder="Search degree or institution..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="card">Loading education records...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No education records yet.</div>
          ) : (
            <div className="admin-list">
              {filtered.map((edu, idx) => (
                <div key={edu.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge
                        category={edu.category_id ? categoryMap.get(edu.category_id) : null}
                        fallbackLabel="Education"
                      />
                      <span className="soft-badge">{edu.status}</span>
                      <span className={`status-pill ${edu.is_published ? 'is-published' : 'is-draft'}`}>
                        {edu.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{edu.degree}</h3>
                    <p className="muted-sm">
                      {edu.institution} • {edu.start_year} – {edu.end_year || edu.status}
                      {edu.grade ? ` • ${formatEducationCgpa(edu)}` : ''}
                    </p>
                  </div>
                  <RecordActionsMenu
                    isPublished={edu.is_published}
                    onView={() => setViewTarget(edu)}
                    onEdit={() => openEdit(edu)}
                    onDelete={() => setDeleteTarget(edu)}
                    onTogglePublish={() => void togglePublish(edu)}
                    onDuplicate={() => void duplicateEdu(edu)}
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
        title="Delete Education"
        description={`Delete "${deleteTarget?.degree}" at "${deleteTarget?.institution}"?`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.degree || ''}
        subtitle={`${viewTarget?.institution || ''} • ${viewTarget?.status || ''}`}
        fields={[
          { label: 'Duration', value: viewTarget ? `${viewTarget.start_year} – ${viewTarget.end_year || viewTarget.status}` : '' },
          { label: 'University / Board', value: viewTarget?.university },
          { label: 'Location', value: viewTarget?.location },
          { label: 'CGPA / Score', value: viewTarget ? formatEducationCgpa(viewTarget) : '' },
          { label: 'Description', value: viewTarget?.description },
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
