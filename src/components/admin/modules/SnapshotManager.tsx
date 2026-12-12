import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_OPTIONS,
  getCategoryIcon,
} from '../../../lib/iconMap';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTable,
  adminInsertRow,
  adminSoftDeleteRow,
  adminUpdateRow,
  logActivity,
} from '../../../services/portfolioService';
import type { ProfessionalSnapshot } from '../../../types/portfolio';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface SnapshotFormState {
  id?: string;
  title: string;
  description: string;
  expanded_details: string;
  icon: string;
  accent_color: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: SnapshotFormState = {
  title: '',
  description: '',
  expanded_details: '',
  icon: 'Sparkles',
  accent_color: '#2563eb',
  display_order: 1,
  is_published: false,
};

export function SnapshotManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<ProfessionalSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<SnapshotFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProfessionalSnapshot | null>(null);
  const [viewTarget, setViewTarget] = useState<ProfessionalSnapshot | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<ProfessionalSnapshot>(
        'professional_snapshots',
        'display_order',
        true
      );
      setItems(rows);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setForm({ ...EMPTY_FORM, display_order: items.length + 1 });
    setEditing(true);
  };

  const openEdit = (snap: ProfessionalSnapshot) => {
    setForm({
      id: snap.id,
      title: snap.title,
      description: snap.description,
      expanded_details: snap.expanded_details || '',
      icon: snap.icon || 'Sparkles',
      accent_color: snap.accent_color || '#2563eb',
      display_order: snap.display_order,
      is_published: snap.is_published,
    });
    setEditing(true);
  };

  const saveSnapshot = async (publishOverride?: boolean) => {
    if (!user?.id || saving) return;
    if (!form.title.trim() || !form.description.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      title: form.title.trim(),
      description: form.description.trim(),
      expanded_details: form.expanded_details.trim(),
      icon: form.icon,
      accent_color: form.accent_color,
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('professional_snapshots', form.id, payload);
        await logActivity(user.id, 'update', 'snapshot', `Updated snapshot: ${payload.title}`, form.id);
        await notify({ type: 'success', message: 'Snapshot updated successfully!' });
      } else {
        const created = await adminInsertRow<ProfessionalSnapshot>('professional_snapshots', payload);
        await logActivity(user.id, 'create', 'snapshot', `Added snapshot: ${payload.title}`, created.id);
        await notify({ type: 'success', message: 'Snapshot added successfully!' });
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

  const togglePublish = async (snap: ProfessionalSnapshot) => {
    const next = !snap.is_published;
    try {
      await adminUpdateRow('professional_snapshots', snap.id, { is_published: next });
      await notify({
        type: 'success',
        message: next ? 'Snapshot published successfully!' : 'Snapshot unpublished.',
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateSnapshot = async (snap: ProfessionalSnapshot) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('professional_snapshots', {
        user_id: user.id,
        title: `${snap.title} (Copy)`,
        description: snap.description,
        expanded_details: snap.expanded_details,
        icon: snap.icon,
        accent_color: snap.accent_color,
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'Snapshot duplicated as draft.' });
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
      adminUpdateRow('professional_snapshots', current.id, { display_order: swap.display_order }),
      adminUpdateRow('professional_snapshots', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('professional_snapshots', deleteTarget.id);
      await logActivity(user.id, 'delete', 'snapshot', `Moved snapshot to Trash: ${deleteTarget.title}`, deleteTarget.id);
      await notify({ type: 'success', message: 'Snapshot moved to Trash!' });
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
          <h2>Professional Snapshot Management</h2>
          <p className="muted">
            Manage concise highlight cards and expandable details displayed on your public portfolio.
          </p>
        </div>
        {!editing && (
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            <span>Add Snapshot</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Snapshot' : 'Add Snapshot'}</h3>
          <div className="form-row-2">
            <div className="form-field">
              <label>Snapshot Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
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
            <label>Description *</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              required
            />
          </div>

          <div className="form-field">
            <label>Expanded Details</label>
            <textarea
              rows={3}
              value={form.expanded_details}
              onChange={(e) => setForm((f) => ({ ...f, expanded_details: e.target.value }))}
              placeholder="Optional detailed insight shown when expanded..."
            />
          </div>

          <div className="form-field">
            <label>Accent Colour</label>
            <div className="color-picker-row">
              {CATEGORY_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  className={`color-swatch ${form.accent_color === preset.hex ? 'is-selected' : ''}`}
                  style={{ backgroundColor: preset.hex }}
                  onClick={() => setForm((f) => ({ ...f, accent_color: preset.hex }))}
                />
              ))}
              <input
                type="color"
                value={form.accent_color}
                onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-field">
            <label>Icon</label>
            <div className="icon-picker-grid">
              {CATEGORY_ICON_OPTIONS.map((iconName) => {
                const Icon = getCategoryIcon(iconName);
                const selected = form.icon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    className={`icon-picker-btn ${selected ? 'is-selected' : ''}`}
                    style={selected ? { borderColor: form.accent_color, color: form.accent_color } : undefined}
                    onClick={() => setForm((f) => ({ ...f, icon: iconName }))}
                    title={iconName}
                  >
                    <Icon size={18} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveSnapshot(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveSnapshot()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveSnapshot(true)}>
              Publish
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="card">Loading snapshots...</div>
      ) : items.length === 0 ? (
        <div className="card empty-card">No snapshots added yet.</div>
      ) : (
        <div className="admin-list">
          {items.map((snap, idx) => {
            const Icon = getCategoryIcon(snap.icon);
            return (
              <div key={snap.id} className="card admin-item-card">
                <div className="admin-item-main">
                  <div className="admin-item-badges">
                    <span
                      className="category-pill"
                      style={{
                        borderColor: `${snap.accent_color}33`,
                        backgroundColor: `${snap.accent_color}12`,
                        color: snap.accent_color,
                      }}
                    >
                      <Icon size={13} />
                      <span>Snapshot</span>
                    </span>
                    <span className={`status-pill ${snap.is_published ? 'is-published' : 'is-draft'}`}>
                      {snap.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <h3>{snap.title}</h3>
                  <p className="muted-sm">{snap.description}</p>
                </div>
                <RecordActionsMenu
                  isPublished={snap.is_published}
                  onView={() => setViewTarget(snap)}
                  onEdit={() => openEdit(snap)}
                  onDelete={() => setDeleteTarget(snap)}
                  onTogglePublish={() => void togglePublish(snap)}
                  onDuplicate={() => void duplicateSnapshot(snap)}
                  onMoveUp={() => void moveOrder(idx, -1)}
                  onMoveDown={() => void moveOrder(idx, 1)}
                />
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move Snapshot to Trash"
        description={`"${deleteTarget?.title}" will be moved to Trash and removed from public view. You can restore it later from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.title || ''}
        subtitle={viewTarget?.is_published ? 'Published' : 'Draft'}
        fields={[
          { label: 'Description', value: viewTarget?.description },
          { label: 'Expanded Details', value: viewTarget?.expanded_details },
          { label: 'Display Order', value: String(viewTarget?.display_order ?? '') },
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
