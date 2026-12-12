import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Upload } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { isValidUrl, mapSupabaseError, parseCommaSeparated } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  deleteStorageFile,
  logActivity,
  uploadStorageFile,
} from '../../../services/portfolioService';
import type { Category, Project } from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface ProjectFormState {
  id?: string;
  title: string;
  category_id: string;
  role: string;
  duration: string;
  description: string;
  objectives: string;
  responsibilities: string;
  start_date: string;
  end_date: string;
  toolsText: string;
  image_url: string;
  image_path: string;
  project_url: string;
  github_url: string;
  outcome: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: ProjectFormState = {
  title: '',
  category_id: '',
  role: '',
  duration: '',
  description: '',
  objectives: '',
  responsibilities: '',
  start_date: '',
  end_date: '',
  toolsText: '',
  image_url: '',
  image_path: '',
  project_url: '',
  github_url: '',
  outcome: '',
  display_order: 1,
  is_published: false,
};

export function ProjectsManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Project[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [viewTarget, setViewTarget] = useState<Project | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [projRows, catRows] = await Promise.all([
        adminFetchTable<Project>('projects', 'display_order', true),
        adminFetchTable<Category>('categories', 'display_order', true),
      ]);
      setItems(projRows);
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

  const projectCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.module_scope === 'project' || c.module_scope === 'all')
      ),
    [categories]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        !search.trim() || item.title.toLowerCase().includes(search.toLowerCase());
      const matchesCat = filterCat === 'all' || item.category_id === filterCat;
      return matchesSearch && matchesCat;
    });
  }, [items, search, filterCat]);

  const openNew = () => {
    setForm({
      ...EMPTY_FORM,
      category_id: projectCategories[0]?.id || categories[0]?.id || '',
      display_order: items.length + 1,
    });
    setEditing(true);
  };

  const openEdit = (proj: Project) => {
    setForm({
      id: proj.id,
      title: proj.title,
      category_id: proj.category_id || '',
      role: proj.role || '',
      duration: proj.duration || '',
      description: proj.description || '',
      objectives: proj.objectives || '',
      responsibilities: proj.responsibilities || '',
      start_date: proj.start_date || '',
      end_date: proj.end_date || '',
      toolsText: (proj.tools_used || []).join(', '),
      image_url: proj.image_url || '',
      image_path: proj.image_path || '',
      project_url: proj.project_url || '',
      github_url: proj.github_url || '',
      outcome: proj.outcome || '',
      display_order: proj.display_order,
      is_published: proj.is_published,
    });
    setEditing(true);
  };

  const handleImageUpload = async (file: File | null) => {
    if (!file || !user?.id) return;
    setUploadingImg(true);
    try {
      const { publicUrl, path } = await uploadStorageFile('project-images', user.id, file, 'image');
      if (form.image_path) {
        await deleteStorageFile('project-images', form.image_path);
      }
      setForm((f) => ({ ...f, image_url: publicUrl, image_path: path }));
      await notify({ type: 'success', message: 'Project image uploaded.' });
    } catch (err) {
      await notify({
        type: 'error',
        message: err instanceof Error ? err.message : 'Upload failed. Please try again.',
      });
    } finally {
      setUploadingImg(false);
    }
  };

  const saveProject = async (publishOverride?: boolean) => {
    if (!user?.id || saving) return;
    if (!form.title.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }
    if (!isValidUrl(form.project_url) || !isValidUrl(form.github_url)) {
      await notify({ type: 'error', message: 'Please provide valid project URLs.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      category_id: form.category_id || null,
      title: form.title.trim(),
      role: form.role.trim(),
      duration: form.duration.trim(),
      description: form.description.trim(),
      objectives: form.objectives.trim(),
      responsibilities: form.responsibilities.trim(),
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      tools_used: parseCommaSeparated(form.toolsText),
      image_url: form.image_url,
      image_path: form.image_path,
      project_url: form.project_url.trim(),
      github_url: form.github_url.trim(),
      outcome: form.outcome.trim(),
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('projects', form.id, payload);
        await logActivity(user.id, 'update', 'project', `Updated project: ${payload.title}`, form.id);
        await notify({
          type: 'success',
          message: nextPublished ? 'Project published successfully.' : 'Project updated successfully!',
          category: 'projects',
          persistToDatabase: true,
          userId: user.id,
        });
      } else {
        const created = await adminInsertRow<Project>('projects', payload);
        await logActivity(user.id, 'create', 'project', `Added project: ${payload.title}`, created.id);
        await notify({
          type: 'success',
          message: nextPublished ? 'Project published successfully.' : 'New project added successfully!',
          category: 'projects',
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
        message: mapSupabaseError(err),
        category: 'projects',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (proj: Project) => {
    const next = !proj.is_published;
    try {
      await adminUpdateRow('projects', proj.id, { is_published: next });
      await notify({
        type: 'success',
        message: next ? 'Project published successfully.' : 'Project moved to draft.',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateProject = async (proj: Project) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('projects', {
        user_id: user.id,
        category_id: proj.category_id,
        title: `${proj.title} (Copy)`,
        role: proj.role,
        duration: proj.duration,
        description: proj.description,
        objectives: proj.objectives,
        responsibilities: proj.responsibilities,
        start_date: proj.start_date,
        end_date: proj.end_date,
        tools_used: proj.tools_used,
        image_url: proj.image_url,
        image_path: '',
        project_url: proj.project_url,
        github_url: proj.github_url,
        outcome: proj.outcome,
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'Project duplicated as draft.' });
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
      adminUpdateRow('projects', current.id, { display_order: swap.display_order }),
      adminUpdateRow('projects', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('projects', deleteTarget.id);
      await logActivity(user.id, 'delete', 'project', `Moved project to Trash: ${deleteTarget.title}`, deleteTarget.id);
      await notify({ type: 'success', message: 'Project moved to Trash!' });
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
          <h2>Projects Management</h2>
          <p className="muted">Showcase applied projects, roles, durations, outcomes, and links.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Add Project</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Project' : 'Add Project'}</h3>
          <div className="form-row-2">
            <div className="form-field">
              <label>Project Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label>Project Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {projectCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Role</label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                placeholder="e.g. Marketing Intern"
              />
            </div>
            <div className="form-field">
              <label>Duration Label</label>
              <input
                type="text"
                value={form.duration}
                onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                placeholder="e.g. 07 Dec 2023 – 06 Jan 2024"
              />
            </div>
          </div>

          <div className="form-field">
            <label>Project Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Project Objectives</label>
              <textarea
                rows={3}
                value={form.objectives}
                onChange={(e) => setForm((f) => ({ ...f, objectives: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Project Responsibilities</label>
              <textarea
                rows={3}
                value={form.responsibilities}
                onChange={(e) => setForm((f) => ({ ...f, responsibilities: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Start Date</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>End Date</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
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

          <div className="form-row-2">
            <div className="form-field">
              <label>Tools &amp; Technologies (comma-separated)</label>
              <input
                type="text"
                value={form.toolsText}
                onChange={(e) => setForm((f) => ({ ...f, toolsText: e.target.value }))}
                placeholder="Excel, Power BI, HRMS"
              />
            </div>
            <div className="form-field">
              <label>Outcome or Achievement</label>
              <input
                type="text"
                value={form.outcome}
                onChange={(e) => setForm((f) => ({ ...f, outcome: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Project URL</label>
              <input
                type="url"
                value={form.project_url}
                onChange={(e) => setForm((f) => ({ ...f, project_url: e.target.value }))}
                placeholder="https://..."
              />
            </div>
            <div className="form-field">
              <label>GitHub URL (if applicable)</label>
              <input
                type="url"
                value={form.github_url}
                onChange={(e) => setForm((f) => ({ ...f, github_url: e.target.value }))}
                placeholder="https://github.com/..."
              />
            </div>
          </div>

          <div className="form-field">
            <label>Project Image</label>
            <div className="doc-upload-bar">
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />
                <span>{uploadingImg ? 'Uploading...' : 'Upload Project Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  disabled={uploadingImg}
                  onChange={(e) => void handleImageUpload(e.target.files?.[0] ?? null)}
                />
              </label>
              {form.image_url && (
                <img src={form.image_url} alt="Preview" className="mini-thumb" />
              )}
            </div>
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveProject(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveProject()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveProject(true)}>
              Publish
            </button>
            {form.id && form.is_published && (
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void saveProject(false)}>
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
                placeholder="Search projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">All Categories</option>
              {projectCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="card">Loading projects...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No projects added yet.</div>
          ) : (
            <div className="admin-list">
              {filtered.map((proj, idx) => (
                <div key={proj.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge
                        category={proj.category_id ? categoryMap.get(proj.category_id) : null}
                        fallbackLabel="Projects"
                      />
                      <span className={`status-pill ${proj.is_published ? 'is-published' : 'is-draft'}`}>
                        {proj.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{proj.title}</h3>
                    {proj.description && <p className="muted-sm">{proj.description}</p>}
                  </div>
                  <RecordActionsMenu
                    isPublished={proj.is_published}
                    onView={() => setViewTarget(proj)}
                    onEdit={() => openEdit(proj)}
                    onDelete={() => setDeleteTarget(proj)}
                    onTogglePublish={() => void togglePublish(proj)}
                    onDuplicate={() => void duplicateProject(proj)}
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
        title="Move Project to Trash"
        description={`"${deleteTarget?.title}" will be moved to Trash and hidden from the portfolio. You can restore it from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.title || ''}
        subtitle={viewTarget?.is_published ? 'Published' : 'Draft'}
        fields={[
          { label: 'Role', value: viewTarget?.role },
          { label: 'Duration', value: viewTarget?.duration },
          { label: 'Description', value: viewTarget?.description },
          { label: 'Objectives', value: viewTarget?.objectives },
          { label: 'Responsibilities', value: viewTarget?.responsibilities },
          { label: 'Outcome', value: viewTarget?.outcome },
          { label: 'Tools Used', value: viewTarget?.tools_used?.join(', ') },
          { label: 'Project URL', value: viewTarget?.project_url },
          { label: 'GitHub URL', value: viewTarget?.github_url },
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
