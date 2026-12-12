import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_OPTIONS,
  getCategoryIcon,
} from '../../../lib/iconMap';
import { isValidUrl, mapSupabaseError, parseCommaSeparated, slugify } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  checkCategoryUsage,
  logActivity,
  reassignCategoryRecords,
} from '../../../services/portfolioService';
import {
  CATEGORY_SCOPES,
  type Category,
  type CategoryScope,
  type CategoryUsageSummary,
  type CustomContent,
} from '../../../types/portfolio';
import { CategoryBadge } from '../../common/CategoryBadge';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface CatFormState {
  id?: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  colour: string;
  module_scope: CategoryScope;
  display_order: number;
  is_active: boolean;
  is_published: boolean;
}

const EMPTY_CAT: CatFormState = {
  name: '',
  slug: '',
  description: '',
  icon: 'Folder',
  colour: '#2563eb',
  module_scope: 'all',
  display_order: 1,
  is_active: true,
  is_published: true,
};

interface CustomContentForm {
  id?: string;
  category_id: string;
  title: string;
  subtitle: string;
  organization: string;
  date_label: string;
  description: string;
  external_url: string;
  tagsText: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_CUSTOM: CustomContentForm = {
  category_id: '',
  title: '',
  subtitle: '',
  organization: '',
  date_label: '',
  description: '',
  external_url: '',
  tagsText: '',
  display_order: 1,
  is_published: false,
};

export function CategoryManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [tab, setTab] = useState<'categories' | 'custom_items'>('categories');
  const [categories, setCategories] = useState<Category[]>([]);
  const [customItems, setCustomItems] = useState<CustomContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCat, setEditingCat] = useState(false);
  const [catForm, setCatForm] = useState<CatFormState>(EMPTY_CAT);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  // Deletion & Reassignment protection state
  const [deleteCatTarget, setDeleteCatTarget] = useState<Category | null>(null);
  const [usageSummary, setUsageSummary] = useState<CategoryUsageSummary | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [checkingUsage, setCheckingUsage] = useState(false);
  const [deletingCat, setDeletingCat] = useState(false);

  // Custom Content state
  const [editingCustom, setEditingCustom] = useState(false);
  const [customForm, setCustomForm] = useState<CustomContentForm>(EMPTY_CUSTOM);
  const [deleteCustomTarget, setDeleteCustomTarget] = useState<CustomContent | null>(null);
  const [viewCatTarget, setViewCatTarget] = useState<Category | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catRows, customRows] = await Promise.all([
        adminFetchTable<Category>('categories', 'display_order', true),
        adminFetchTable<CustomContent>('custom_contents', 'display_order', true),
      ]);
      setCategories(catRows);
      setCustomItems(customRows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredCats = useMemo(() => {
    if (!search.trim()) return categories;
    const q = search.toLowerCase();
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.module_scope.toLowerCase().includes(q)
    );
  }, [categories, search]);

  const openNewCategory = () => {
    setCatForm({
      ...EMPTY_CAT,
      display_order: categories.length + 1,
    });
    setEditingCat(true);
  };

  const openEditCategory = (cat: Category) => {
    setCatForm({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description || '',
      icon: cat.icon || 'Folder',
      colour: cat.colour || '#2563eb',
      module_scope: cat.module_scope,
      display_order: cat.display_order,
      is_active: cat.is_active,
      is_published: cat.is_published,
    });
    setEditingCat(true);
  };

  const saveCategory = async (publishOverride?: boolean) => {
    if (!user?.id) return;
    if (!catForm.name.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    const computedSlug = slugify(catForm.slug || catForm.name);
    if (!computedSlug) {
      await notify({ type: 'warning', message: 'Please enter a valid category name.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : catForm.is_published;
    const payload = {
      user_id: user.id,
      name: catForm.name.trim(),
      slug: computedSlug,
      description: catForm.description.trim(),
      icon: catForm.icon,
      colour: catForm.colour,
      module_scope: catForm.module_scope,
      display_order: Number(catForm.display_order) || 1,
      is_active: catForm.is_active,
      is_published: nextPublished,
    };

    try {
      if (catForm.id) {
        await adminUpdateRow('categories', catForm.id, payload);
        await logActivity(user.id, 'update', 'category', `Updated category: ${payload.name}`, catForm.id);
        await notify({
          type: 'success',
          title: 'Category Updated',
          message: 'Category updated successfully!',
          category: 'categories',
          persistToDatabase: true,
          userId: user.id,
        });
      } else {
        const created = await adminInsertRow<Category>('categories', payload);
        await logActivity(user.id, 'create', 'category', `Created category: ${payload.name}`, created.id);
        await notify({
          type: 'success',
          title: 'Category Created',
          message: 'New category created successfully!',
          category: 'categories',
          persistToDatabase: true,
          userId: user.id,
        });
      }
      setEditingCat(false);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        title: 'Category Error',
        message: mapSupabaseError(err),
        category: 'categories',
        persistToDatabase: true,
        userId: user.id,
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat: Category) => {
    const next = !cat.is_active;
    try {
      await adminUpdateRow('categories', cat.id, { is_active: next });
      await notify({
        type: 'success',
        message: 'Category updated successfully!',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const toggleCatPublish = async (cat: Category) => {
    const next = !cat.is_published;
    try {
      await adminUpdateRow('categories', cat.id, { is_published: next });
      await notify({
        type: 'success',
        message: 'Category updated successfully!',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const moveCatOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const current = categories[index];
    const swap = categories[targetIdx];
    await Promise.all([
      adminUpdateRow('categories', current.id, { display_order: swap.display_order }),
      adminUpdateRow('categories', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const requestDeleteCategory = async (cat: Category) => {
    setDeleteCatTarget(cat);
    setCheckingUsage(true);
    setReassignTargetId('');
    try {
      const summary = await checkCategoryUsage(cat.id);
      setUsageSummary(summary);
      if (summary.total > 0) {
        const alternative = categories.find((c) => c.id !== cat.id && c.is_active);
        if (alternative) setReassignTargetId(alternative.id);
      }
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
      setDeleteCatTarget(null);
    } finally {
      setCheckingUsage(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCatTarget || !user?.id) return;
    if (usageSummary && usageSummary.total > 0 && !reassignTargetId) {
      await notify({
        type: 'warning',
        message: 'Please select a replacement category to reassign associated records first.',
      });
      return;
    }

    setDeletingCat(true);
    try {
      if (usageSummary && usageSummary.total > 0 && reassignTargetId) {
        await reassignCategoryRecords(deleteCatTarget.id, reassignTargetId);
      }

      await adminSoftDeleteRow('categories', deleteCatTarget.id);

      await logActivity(
        user.id,
        'delete',
        'category',
        `Moved category to Trash: ${deleteCatTarget.name}`,
        deleteCatTarget.id
      );
      await notify({
        type: 'success',
        title: 'Category Moved to Trash',
        message: 'Category deleted successfully!',
        category: 'categories',
        persistToDatabase: true,
        userId: user.id,
      });
      setDeleteCatTarget(null);
      setUsageSummary(null);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({
        type: 'error',
        message: mapSupabaseError(err),
      });
    } finally {
      setDeletingCat(false);
    }
  };

  // Custom Category Content Handlers
  const saveCustomContent = async (publishOverride?: boolean) => {
    if (!user?.id) return;
    if (!customForm.category_id || !customForm.title.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }
    if (!isValidUrl(customForm.external_url)) {
      await notify({ type: 'error', message: 'Please enter a valid URL.' });
      return;
    }

    setSaving(true);
    const nextPublished =
      publishOverride !== undefined ? publishOverride : customForm.is_published;
    const payload = {
      user_id: user.id,
      category_id: customForm.category_id,
      title: customForm.title.trim(),
      subtitle: customForm.subtitle.trim(),
      organization: customForm.organization.trim(),
      date_label: customForm.date_label.trim(),
      description: customForm.description.trim(),
      external_url: customForm.external_url.trim(),
      tags: parseCommaSeparated(customForm.tagsText),
      display_order: Number(customForm.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (customForm.id) {
        await adminUpdateRow('custom_contents', customForm.id, payload);
        await notify({ type: 'success', message: 'Custom section entry updated!' });
      } else {
        await adminInsertRow('custom_contents', payload);
        await notify({ type: 'success', message: 'Custom section entry created!' });
      }
      setEditingCustom(false);
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCustom = async () => {
    if (!deleteCustomTarget) return;
    try {
      await adminSoftDeleteRow('custom_contents', deleteCustomTarget.id);
      await notify({ type: 'success', message: 'Custom entry moved to Trash.' });
      setDeleteCustomTarget(null);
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
          <h2>Category Management</h2>
          <p className="muted">
            Create unlimited categories, customize icons & colours, and manage custom category entries.
          </p>
        </div>
        <div className="tab-switch">
          <button
            type="button"
            className={`btn btn-sm ${tab === 'categories' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('categories')}
          >
            <Layers size={14} />
            <span>Categories ({categories.length})</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'custom_items' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('custom_items')}
          >
            <span>Custom Entries ({customItems.length})</span>
          </button>
        </div>
      </div>

      {tab === 'categories' ? (
        editingCat ? (
          <div className="card form-card">
            <h3>{catForm.id ? 'Edit Category' : 'Add New Category'}</h3>

            <div className="form-row-3">
              <div className="form-field">
                <label>Category Name *</label>
                <input
                  type="text"
                  value={catForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCatForm((f) => ({
                      ...f,
                      name,
                      slug: f.id ? f.slug : slugify(name),
                    }));
                  }}
                  placeholder="e.g. Leadership & Awards"
                  required
                />
              </div>
              <div className="form-field">
                <label>Slug</label>
                <input
                  type="text"
                  value={catForm.slug}
                  onChange={(e) => setCatForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                  placeholder="leadership-awards"
                />
              </div>
              <div className="form-field">
                <label>Module Scope</label>
                <select
                  value={catForm.module_scope}
                  onChange={(e) =>
                    setCatForm((f) => ({ ...f, module_scope: e.target.value as CategoryScope }))
                  }
                >
                  {CATEGORY_SCOPES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-field">
              <label>Description</label>
              <input
                type="text"
                value={catForm.description}
                onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe what content belongs in this category..."
              />
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label>Category Colour</label>
                <div className="color-picker-row">
                  {CATEGORY_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      className={`color-swatch ${catForm.colour === preset.hex ? 'is-selected' : ''}`}
                      style={{ backgroundColor: preset.hex }}
                      title={preset.name}
                      onClick={() => setCatForm((f) => ({ ...f, colour: preset.hex }))}
                    />
                  ))}
                  <input
                    type="color"
                    value={catForm.colour}
                    onChange={(e) => setCatForm((f) => ({ ...f, colour: e.target.value }))}
                    aria-label="Custom category colour"
                  />
                </div>
              </div>

              <div className="form-field">
                <label>Display Order</label>
                <input
                  type="number"
                  min={1}
                  value={catForm.display_order}
                  onChange={(e) =>
                    setCatForm((f) => ({ ...f, display_order: Number(e.target.value) }))
                  }
                />
              </div>
            </div>

            <div className="form-field">
              <label>Select Icon</label>
              <div className="icon-picker-grid">
                {CATEGORY_ICON_OPTIONS.map((iconName) => {
                  const Icon = getCategoryIcon(iconName);
                  const selected = catForm.icon === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      className={`icon-picker-btn ${selected ? 'is-selected' : ''}`}
                      style={selected ? { borderColor: catForm.colour, color: catForm.colour } : undefined}
                      onClick={() => setCatForm((f) => ({ ...f, icon: iconName }))}
                      title={iconName}
                    >
                      <Icon size={18} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-row-2">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={catForm.is_active}
                  onChange={(e) => setCatForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                <span>Category Active (Available in Dropdowns)</span>
              </label>
            </div>

            <div className="form-actions-bar">
              <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveCategory(false)}>
                Save Draft
              </button>
              <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveCategory()}>
                Save Changes
              </button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveCategory(true)}>
                Publish
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditingCat(false)}>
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
                  placeholder="Search categories..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={openNewCategory}>
                <Plus size={16} />
                <span>Add Category</span>
              </button>
            </div>

            {loading ? (
              <div className="card">Loading categories...</div>
            ) : (
              <div className="admin-list">
                {filteredCats.map((cat, idx) => (
                  <div key={cat.id} className="card admin-item-card">
                    <div className="admin-item-main">
                      <div className="admin-item-badges">
                        <CategoryBadge category={cat} />
                        <span className="soft-badge">Scope: {cat.module_scope}</span>
                        <span className={`status-pill ${cat.is_active ? 'is-published' : 'is-draft'}`}>
                          {cat.is_active ? 'Active' : 'Inactive'}
                        </span>
                        <span className={`status-pill ${cat.is_published ? 'is-published' : 'is-draft'}`}>
                          {cat.is_published ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      <h3>{cat.name}</h3>
                      {cat.description && <p className="muted-sm">{cat.description}</p>}
                    </div>
                    <RecordActionsMenu
                      isPublished={cat.is_published}
                      onView={() => setViewCatTarget(cat)}
                      onEdit={() => openEditCategory(cat)}
                      onDelete={() => void requestDeleteCategory(cat)}
                      onTogglePublish={() => void toggleCatPublish(cat)}
                      onDuplicate={() => void toggleActive(cat)}
                      onMoveUp={() => void moveCatOrder(idx, -1)}
                      onMoveDown={() => void moveCatOrder(idx, 1)}
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )
      ) : editingCustom ? (
        <div className="card form-card">
          <h3>{customForm.id ? 'Edit Custom Entry' : 'Add Custom Category Entry'}</h3>
          <div className="form-row-2">
            <div className="form-field">
              <label>Category *</label>
              <select
                value={customForm.category_id}
                onChange={(e) => setCustomForm((f) => ({ ...f, category_id: e.target.value }))}
              >
                <option value="">Select category...</option>
                {categories
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.module_scope})
                    </option>
                  ))}
              </select>
            </div>
            <div className="form-field">
              <label>Title *</label>
              <input
                type="text"
                value={customForm.title}
                onChange={(e) => setCustomForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label>Subtitle / Role</label>
              <input
                type="text"
                value={customForm.subtitle}
                onChange={(e) => setCustomForm((f) => ({ ...f, subtitle: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Organisation / Publisher</label>
              <input
                type="text"
                value={customForm.organization}
                onChange={(e) => setCustomForm((f) => ({ ...f, organization: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>Date / Period Label</label>
              <input
                type="text"
                value={customForm.date_label}
                onChange={(e) => setCustomForm((f) => ({ ...f, date_label: e.target.value }))}
                placeholder="e.g. March 2025"
              />
            </div>
          </div>

          <div className="form-field">
            <label>Description</label>
            <textarea
              rows={3}
              value={customForm.description}
              onChange={(e) => setCustomForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label>Reference URL</label>
              <input
                type="url"
                value={customForm.external_url}
                onChange={(e) => setCustomForm((f) => ({ ...f, external_url: e.target.value }))}
                placeholder="https://..."
              />
            </div>
            <div className="form-field">
              <label>Tags (comma-separated)</label>
              <input
                type="text"
                value={customForm.tagsText}
                onChange={(e) => setCustomForm((f) => ({ ...f, tagsText: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveCustomContent(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveCustomContent(true)}>
              Publish
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditingCustom(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="toolbar-row card">
            <p className="muted-sm">
              Add dynamic items under Achievements, Training, Volunteering, Publications, or any custom category.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const defaultCat =
                  categories.find((c) => c.module_scope === 'custom' || c.module_scope === 'achievement')
                    ?.id ||
                  categories[0]?.id ||
                  '';
                setCustomForm({
                  ...EMPTY_CUSTOM,
                  category_id: defaultCat,
                  display_order: customItems.length + 1,
                });
                setEditingCustom(true);
              }}
            >
              <Plus size={16} />
              <span>Add Custom Entry</span>
            </button>
          </div>

          <div className="admin-list">
            {customItems.length === 0 ? (
              <div className="card empty-card">No custom category entries yet.</div>
            ) : (
              customItems.map((item) => (
                <div key={item.id} className="card admin-item-card">
                  <div className="admin-item-main">
                    <div className="admin-item-badges">
                      <CategoryBadge category={categoryMap.get(item.category_id)} />
                      <span className={`status-pill ${item.is_published ? 'is-published' : 'is-draft'}`}>
                        {item.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h3>{item.title}</h3>
                    <p className="muted-sm">{[item.subtitle, item.organization, item.date_label].filter(Boolean).join(' • ')}</p>
                  </div>
                  <div className="admin-item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setCustomForm({
                          id: item.id,
                          category_id: item.category_id,
                          title: item.title,
                          subtitle: item.subtitle || '',
                          organization: item.organization || '',
                          date_label: item.date_label || '',
                          description: item.description || '',
                          external_url: item.external_url || '',
                          tagsText: (item.tags || []).join(', '),
                          display_order: item.display_order,
                          is_published: item.is_published,
                        });
                        setEditingCustom(true);
                      }}
                      title="Edit"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn text-danger"
                      onClick={() => setDeleteCustomTarget(item)}
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        title={
          usageSummary && usageSummary.total > 0
            ? 'Category In Use — Reassign Before Deleting'
            : 'Delete Category'
        }
        description={
          checkingUsage
            ? 'Checking associated portfolio records...'
            : usageSummary && usageSummary.total > 0
              ? `"${deleteCatTarget?.name}" currently has ${usageSummary.total} associated record(s). Choose a target category to safely reassign them before deletion so no content is lost.`
              : `Are you sure you want to delete "${deleteCatTarget?.name}"?`
        }
        variant={usageSummary && usageSummary.total > 0 ? 'warning' : 'danger'}
        confirmLabel={
          usageSummary && usageSummary.total > 0 ? 'Reassign & Delete' : 'Delete Category'
        }
        busy={checkingUsage || deletingCat}
        onConfirm={() => void confirmDeleteCategory()}
        onCancel={() => {
          setDeleteCatTarget(null);
          setUsageSummary(null);
        }}
      >
        {usageSummary && usageSummary.total > 0 && (
          <div className="reassign-box">
            <ul className="muted-sm" style={{ marginBottom: '0.75rem' }}>
              {usageSummary.experiences > 0 && <li>Experiences: {usageSummary.experiences}</li>}
              {usageSummary.skills > 0 && <li>Skills: {usageSummary.skills}</li>}
              {usageSummary.education > 0 && <li>Education: {usageSummary.education}</li>}
              {usageSummary.projects > 0 && <li>Projects: {usageSummary.projects}</li>}
              {usageSummary.certificates > 0 && <li>Certificates: {usageSummary.certificates}</li>}
              {usageSummary.custom_contents > 0 && (
                <li>Custom Entries: {usageSummary.custom_contents}</li>
              )}
            </ul>
            <div className="form-field">
              <label>Reassign Associated Records To *</label>
              <select
                value={reassignTargetId}
                onChange={(e) => setReassignTargetId(e.target.value)}
              >
                <option value="">Select replacement category...</option>
                {categories
                  .filter((c) => c.id !== deleteCatTarget?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteCustomTarget)}
        title="Delete Custom Entry"
        description={`Delete "${deleteCustomTarget?.title}"?`}
        onConfirm={() => void confirmDeleteCustom()}
        onCancel={() => setDeleteCustomTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewCatTarget)}
        title={viewCatTarget?.name || ''}
        subtitle={`Scope: ${viewCatTarget?.module_scope || 'all'}`}
        fields={[
          { label: 'Slug', value: viewCatTarget?.slug },
          { label: 'Description', value: viewCatTarget?.description },
          { label: 'Active', value: viewCatTarget?.is_active ? 'Active' : 'Inactive' },
          { label: 'Published', value: viewCatTarget?.is_published ? 'Published' : 'Draft' },
          { label: 'Display Order', value: String(viewCatTarget?.display_order ?? '') },
        ]}
        onClose={() => setViewCatTarget(null)}
        onEdit={() => {
          if (viewCatTarget) {
            const t = viewCatTarget;
            setViewCatTarget(null);
            openEditCategory(t);
          }
        }}
      />
    </div>
  );
}
