import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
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
  LANGUAGE_PROFICIENCIES,
  type Language,
  type LanguageProficiency,
} from '../../../types/portfolio';
import { ConfirmDialog } from '../../common/ConfirmDialog';
import { RecordActionsMenu } from '../../common/RecordActionsMenu';
import { RecordViewModal } from '../../common/RecordViewModal';

interface LangFormState {
  id?: string;
  name: string;
  proficiency: LanguageProficiency;
  notes: string;
  display_order: number;
  is_published: boolean;
}

const EMPTY_FORM: LangFormState = {
  name: '',
  proficiency: 'Professional Working',
  notes: '',
  display_order: 1,
  is_published: true,
};

export function LanguagesManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<Language[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<LangFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Language | null>(null);
  const [viewTarget, setViewTarget] = useState<Language | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<Language>('languages', 'display_order', true);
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

  const openEdit = (lang: Language) => {
    setForm({
      id: lang.id,
      name: lang.name,
      proficiency: lang.proficiency,
      notes: lang.notes || '',
      display_order: lang.display_order,
      is_published: lang.is_published,
    });
    setEditing(true);
  };

  const saveLanguage = async (publishOverride?: boolean) => {
    if (!user?.id || saving) return;
    if (!form.name.trim()) {
      await notify({ type: 'warning', message: 'Please complete all required fields.' });
      return;
    }

    setSaving(true);
    const nextPublished = publishOverride !== undefined ? publishOverride : form.is_published;
    const payload = {
      user_id: user.id,
      name: form.name.trim(),
      proficiency: form.proficiency,
      notes: form.notes.trim(),
      display_order: Number(form.display_order) || 1,
      is_published: nextPublished,
    };

    try {
      if (form.id) {
        await adminUpdateRow('languages', form.id, payload);
        await logActivity(user.id, 'update', 'language', `Updated language: ${payload.name}`, form.id);
        await notify({ type: 'success', message: 'Language updated successfully!' });
      } else {
        const created = await adminInsertRow<Language>('languages', payload);
        await logActivity(user.id, 'create', 'language', `Added language: ${payload.name}`, created.id);
        await notify({ type: 'success', message: 'Language added successfully!' });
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

  const togglePublish = async (lang: Language) => {
    const next = !lang.is_published;
    try {
      await adminUpdateRow('languages', lang.id, { is_published: next });
      await notify({ type: 'success', message: next ? 'Language published.' : 'Language unpublished.' });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    }
  };

  const duplicateLanguage = async (lang: Language) => {
    if (!user?.id) return;
    try {
      await adminInsertRow('languages', {
        user_id: user.id,
        name: `${lang.name} (Copy)`,
        proficiency: lang.proficiency,
        notes: lang.notes,
        display_order: items.length + 1,
        is_published: false,
      });
      await notify({ type: 'success', message: 'Language duplicated as draft.' });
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
      adminUpdateRow('languages', current.id, { display_order: swap.display_order }),
      adminUpdateRow('languages', swap.id, { display_order: current.display_order }),
    ]);
    await load();
    triggerPublicPortfolioRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    try {
      await adminSoftDeleteRow('languages', deleteTarget.id);
      await logActivity(user.id, 'delete', 'language', `Moved language to Trash: ${deleteTarget.name}`, deleteTarget.id);
      await notify({ type: 'success', message: 'Language moved to Trash!' });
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
          <h2>Languages Management</h2>
          <p className="muted">Manage spoken and written language proficiencies.</p>
        </div>
        {!editing && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setForm({ ...EMPTY_FORM, display_order: items.length + 1 });
              setEditing(true);
            }}
          >
            <Plus size={16} />
            <span>Add Language</span>
          </button>
        )}
      </div>

      {editing ? (
        <div className="card form-card">
          <h3>{form.id ? 'Edit Language' : 'Add Language'}</h3>
          <div className="form-row-3">
            <div className="form-field">
              <label>Language Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. English, Tamil"
                required
              />
            </div>
            <div className="form-field">
              <label>Proficiency</label>
              <select
                value={form.proficiency}
                onChange={(e) =>
                  setForm((f) => ({ ...f, proficiency: e.target.value as LanguageProficiency }))
                }
              >
                {LANGUAGE_PROFICIENCIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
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
            <label>Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional certification or context"
            />
          </div>

          <div className="form-actions-bar">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveLanguage(false)}>
              Save Draft
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void saveLanguage()}>
              Save Changes
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveLanguage(true)}>
              Publish
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="card">Loading languages...</div>
      ) : items.length === 0 ? (
        <div className="card empty-card">No languages added yet.</div>
      ) : (
        <div className="admin-list">
          {items.map((lang, idx) => (
            <div key={lang.id} className="card admin-item-card">
              <div className="admin-item-main">
                <div className="admin-item-badges">
                  <span className="soft-badge">{lang.proficiency}</span>
                  <span className={`status-pill ${lang.is_published ? 'is-published' : 'is-draft'}`}>
                    {lang.is_published ? 'Published' : 'Draft'}
                  </span>
                </div>
                <h3>{lang.name}</h3>
                {lang.notes && <p className="muted-sm">{lang.notes}</p>}
              </div>
              <RecordActionsMenu
                isPublished={lang.is_published}
                onView={() => setViewTarget(lang)}
                onEdit={() => openEdit(lang)}
                onDelete={() => setDeleteTarget(lang)}
                onTogglePublish={() => void togglePublish(lang)}
                onDuplicate={() => void duplicateLanguage(lang)}
                onMoveUp={() => void moveOrder(idx, -1)}
                onMoveDown={() => void moveOrder(idx, 1)}
              />
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move Language to Trash"
        description={`"${deleteTarget?.name}" will be moved to Trash and hidden from the portfolio. You can restore it from Trash & Recovery.`}
        confirmLabel="Move to Trash"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <RecordViewModal
        open={Boolean(viewTarget)}
        title={viewTarget?.name || ''}
        subtitle={viewTarget?.proficiency || ''}
        fields={[
          { label: 'Proficiency', value: viewTarget?.proficiency },
          { label: 'Notes', value: viewTarget?.notes },
          { label: 'Status', value: viewTarget?.is_published ? 'Published' : 'Draft' },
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
