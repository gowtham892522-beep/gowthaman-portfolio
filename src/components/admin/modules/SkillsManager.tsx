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
import {
  PROFICIENCY_LEVELS,
  type Category,
  type ProficiencyLevel,
  type Skill,
} from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface SkillFormState {
  id?: string;
  name: string;
  category_id: string;
  proficiency_level: ProficiencyLevel;
  proficiency_percent: number;
  description: string;
  display_order: number;
  is_active: boolean;
  is_published: boolean;
}

const EMPTY_FORM: SkillFormState = {
  name: '',
  category_id: '',
  proficiency_level: 'Intermediate',
  proficiency_percent: 75,
  description: '',
  display_order: 1,
  is_active: true,
  is_published: false,
};

export function SkillsManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Skill[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<SkillFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<Skill | null>(null);
  const [viewTarget, setViewTarget] = useState<Skill | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [skillRows, catRows] = await Promise.all([
        adminFetchTable<Skill>('skills', 'display_order', true),
        adminFetchTable<Category>('categories', 'display_order', true),
      ]);
      setItems(skillRows);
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

  const skillCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.module_scope === 'skill' || c.module_scope === 'all')
      ),
    [categories]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        !search.trim() || item.name.toLowerCase().includes(search.toLowerCase());
      const matchesCat = filterCat === 'all' || item.category_id === filterCat;
      return matchesSearch && matchesCat;
    });
  }, [items, search, filterCat]);

  const openNew = () => {
    setForm({
      ...EMPTY_FORM,
      category_id: skillCategories[0]?.id || categories[0]?.id || '',
      display_order: items.length + 1,
    });
    setEditing(true);
  };

  const openEdit = (skill: Skill) => {
    setForm({
      id: skill.id,
      name: skill.name,
      category_id: skill.category_id || '',
      proficiency_level: skill.proficiency_level,
      proficiency_percent: skill.proficiency_percent,
      description: skill.description || '',
      display_order: skill.display_order,
      is_active: skill.is_active ?? true,
      is_published: skill.is_published,
    });
    setEditing(true);
  };

  const saveSkill = async (publishOverride?: boolean) => {
    if (!user?.id || saving) return;
    if (!form.name.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      category_id: form.category_id || null,
      name: form.name.trim(),
      proficiency_level: form.proficiency_level,
      proficiency_percent: Math.min(100, Math.max(1, Number(form.proficiency_percent) || 75)),
      description: form.description.trim(),
      display_order: Number(form.display_order) || 1,
      is_active: form.is_active,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('skills', form.id, payload);
        await logActivity(user.id, 'update', 'skill', `Updated skill: ${payload.name}`, form.id);
        await notify({
          type: 'success',
          message: 'Skill updated successfully!',
          category: 'skills',
          persistToDatabase: true,
          userId: user.id,
        });
      } else {
        const created = await adminInsertRow<Skill>('skills', payload);
        await logActivity(user.id, 'create', 'skill', `Added skill: ${payload.name}`, created.id);
        await notify({
          type: 'success',
          message: 'New skill added successfully.',
          category: 'skills',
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
        category: 'skills',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (skill: Skill) => {
    const next = !skill.is_published;
    try {
      await adminUpdateRow('skills', skill.id, { is_published: next });
      await notify({
        type: 'success',
        message: next ? 'Skill published successfully!' : 'Skill moved to draft.',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateSkill = async (skill: Skill) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('skills', {
        user_id: user.id,
        category_id: skill.category_id,
        name: `${skill.name} (Copy)`,
        proficiency_level: skill.proficiency_level,
        proficiency_percent: skill.proficiency_percent,
        description: skill.description,
        display_order: items.length + 1,
        is_active: skill.is_active ?? true,
        is_published: false,
      });
      await notify({ type: 'success', message: 'New skill added successfully.' });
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
      adminUpdateRow('skills', current.id, { display_order: swap.display_order }),
      adminUpdateRow('skills', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('skills', deleteTarget.id);
      await logActivity(user.id, 'delete', 'skill', `Moved skill to Trash: ${deleteTarget.name}`, deleteTarget.id);
      await notify({
        type: 'success',
        message: 'Skill moved to Trash!',
        category: 'skills',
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
          <h2>Skills Management</h2>
          <p className="muted">Manage competencies, proficiency levels, active status, and categories.</p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Add Skill</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Skill' : 'Add New Skill'}</h3>
          <div className="form-row-2">
            <div className="form-field">
              <label>Skill Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Talent Acquisition & Onboarding"
                required
              />
            </div>
            <div className="form-field">
              <label>Skill Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {skillCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Proficiency Level</label>
              <select
                value={form.proficiency_level}
                onChange={(e) =>
                  setForm((f) => ({ ...f, proficiency_level: e.target.value as ProficiencyLevel }))
                }
              >
                {PROFICIENCY_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>Proficiency ({form.proficiency_percent}%)</label>
              <input
                type="range"
                min={10}
                max={100}
                value={form.proficiency_percent}
                onChange={(e) =>
                  setForm((f) => ({ ...f, proficiency_percent: Number(e.target.value) }))
                }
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
            <label>Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Context on practical application or tools..."
            />
          </div>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            <span>Skill Active (Visible when published)</span>
          </label>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveSkill(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveSkill()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveSkill(true)}>
              Publish
            </button>
            {form.id && form.is_published && (
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => void saveSkill(false)}>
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
                placeholder="Search skills..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">All Categories</option>
              {skillCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="card">Loading skills...</div>
          ) : filtered.length === 0 ? (
            <div className="card empty-card">No skills added yet.</div>
          ) : (
            <div className="admin-list">
              {filtered.map((skill, idx) => (
                <div key={skill.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge
                        category={skill.category_id ? categoryMap.get(skill.category_id) : null}
                        fallbackLabel="Skills"
                      />
                      <span className="soft-badge">
                        {skill.proficiency_level} ({skill.proficiency_percent}%)
                      </span>
                      <span className={`status-pill ${skill.is_active !== false ? 'is-published' : 'is-draft'}`}>
                        {skill.is_active !== false ? 'Active' : 'Inactive'}
                      </span>
                      <span className={`status-pill ${skill.is_published ? 'is-published' : 'is-draft'}`}>
                        {skill.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{skill.name}</h3>
                    {skill.description && <p className="muted-sm">{skill.description}</p>}
                  </div>
                  <RecordActionsMenu
                    isPublished={skill.is_published}
                    onView={() => setViewTarget(skill)}
                    onEdit={() => openEdit(skill)}
                    onDelete={() => setDeleteTarget(skill)}
                    onTogglePublish={() => void togglePublish(skill)}
                    onDuplicate={() => void duplicateSkill(skill)}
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
        title="Move Skill to Trash"
        description={`"${deleteTarget?.name}" will be moved to Trash and hidden from the portfolio. You can restore it from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.name || ''}
        subtitle={
          viewTarget
            ? `${viewTarget.proficiency_level} (${viewTarget.proficiency_percent}%)`
            : ''
        }
        fields={[
          {
            label: 'Category',
            value: viewTarget?.category_id
              ? categoryMap.get(viewTarget.category_id)?.name
              : 'General',
          },
          { label: 'Active Status', value: viewTarget?.is_active !== false ? 'Active' : 'Inactive' },
          { label: 'Publish Status', value: viewTarget?.is_published ? 'Published' : 'Draft' },
          { label: 'Description', value: viewTarget?.description },
        ]}
        onClose={() => setViewTarget(null)}
        onEdit={() => {
          if (viewTarget) {
            const t = viewTarget;
            setViewTarget(null);
            openEdit(t);
          }
        }}
      />
    </div>
  );
}
