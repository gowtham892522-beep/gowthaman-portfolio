import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { triggerPublicPortfolioRefresh } from '../../../hooks/usePublicPortfolio';
import { mapSupabaseError } from '../../../lib/validation';
import {
  adminFetchTrashedTable,
  adminPermanentDeleteRow,
  adminRestoreRow,
  deleteStorageFileIfUnused,
  logActivity,
  type TrashableTable,
} from '../../../services/portfolioService';
import { ConfirmDialog } from '../../common/ConfirmDialog';

interface TrashedItem {
  id: string;
  table: TrashableTable;
  label: string;
  title: string;
  deleted_at: string;
  raw: Record<string, unknown>;
}

const TRASH_SOURCES: { table: TrashableTable; label: string; titleField: string }[] = [
  { table: 'experiences', label: 'Experience', titleField: 'title' },
  { table: 'certificates', label: 'Certificate', titleField: 'title' },
  { table: 'skills', label: 'Skill', titleField: 'name' },
  { table: 'education', label: 'Education', titleField: 'degree' },
  { table: 'projects', label: 'Project', titleField: 'title' },
  { table: 'categories', label: 'Category', titleField: 'name' },
  { table: 'languages', label: 'Language', titleField: 'name' },
  { table: 'professional_snapshots', label: 'Snapshot', titleField: 'title' },
  { table: 'custom_contents', label: 'Custom Entry', titleField: 'title' },
];

export function TrashManager() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [items, setItems] = useState<TrashedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [permDeleteTarget, setPermDeleteTarget] = useState<TrashedItem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.all(
        TRASH_SOURCES.map(async (src) => {
          const rows = await adminFetchTrashedTable<Record<string, unknown>>(src.table);
          return rows.map((r) => ({
            id: String(r.id),
            table: src.table,
            label: src.label,
            title: String(r[src.titleField] || 'Untitled'),
            deleted_at: String(r.deleted_at || ''),
            raw: r,
          }));
        })
      );
      const merged = results
        .flat()
        .sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
      setItems(merged);
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRestore = async (item: TrashedItem) => {
    if (!user?.id || busy) return;
    setBusy(true);
    try {
      await adminRestoreRow(item.table, item.id);
      await logActivity(user.id, 'restore', item.label.toLowerCase(), `Restored from Trash: ${item.title}`, item.id);
      await notify({
        type: 'success',
        title: 'Record Restored',
        message: `${item.label} "${item.title}" restored successfully!`,
        category: 'trash',
        persistToDatabase: true,
        userId: user.id,
      });
      await load();
      triggerPublicPortfolioRefresh();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setBusy(false);
    }
  };

  const confirmPermanentDelete = async () => {
    if (!permDeleteTarget || !user?.id || busy) return;
    setBusy(true);
    try {
      // Safely remove storage files ONLY if no other record references them
      if (permDeleteTarget.table === 'certificates') {
        await deleteStorageFileIfUnused(
          'certificates',
          'certificates',
          'pdf_path',
          permDeleteTarget.raw.pdf_path as string | undefined,
          permDeleteTarget.id
        );
        await deleteStorageFileIfUnused(
          'certificates',
          'certificates',
          'thumbnail_path',
          permDeleteTarget.raw.thumbnail_path as string | undefined,
          permDeleteTarget.id
        );
      } else if (permDeleteTarget.table === 'projects') {
        await deleteStorageFileIfUnused(
          'project-images',
          'projects',
          'image_path',
          permDeleteTarget.raw.image_path as string | undefined,
          permDeleteTarget.id
        );
      }

      await adminPermanentDeleteRow(permDeleteTarget.table, permDeleteTarget.id);
      await logActivity(
        user.id,
        'permanent_delete',
        permDeleteTarget.label.toLowerCase(),
        `Permanently deleted ${permDeleteTarget.label}: ${permDeleteTarget.title}`,
        permDeleteTarget.id
      );
      await notify({
        type: 'success',
        title: 'Permanently Deleted',
        message: `${permDeleteTarget.label} "${permDeleteTarget.title}" permanently removed.`,
        category: 'trash',
        persistToDatabase: true,
        userId: user.id,
      });
      setPermDeleteTarget(null);
      await load();
    } catch (err) {
      await notify({ type: 'error', message: mapSupabaseError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-module">
      <div className="module-header">
        <div>
          <h2>Trash &amp; Recovery</h2>
          <p className="muted">
            Restore accidentally deleted records or permanently erase items from storage and database.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="card">Loading trash...</div>
      ) : items.length === 0 ? (
        <div className="card empty-card">Trash is empty. Deleted records appear here for safe recovery.</div>
      ) : (
        <div className="admin-list">
          {items.map((item) => (
            <div key={`${item.table}-${item.id}`} className="card admin-item-card">
              <div className="admin-item-main">
                <div className="admin-item-badges">
                  <span className="soft-badge">{item.label}</span>
                  <span className="muted-sm">
                    Deleted: {item.deleted_at ? new Date(item.deleted_at).toLocaleString() : 'Recently'}
                  </span>
                </div>
                <h3>{item.title}</h3>
              </div>
              <div className="admin-item-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={() => void handleRestore(item)}
                >
                  <RotateCcw size={14} />
                  <span>Restore</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy}
                  onClick={() => setPermDeleteTarget(item)}
                >
                  <Trash2 size={14} />
                  <span>Delete Permanently</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(permDeleteTarget)}
        title="Permanent Delete (Irreversible)"
        description={`Are you sure you want to permanently delete ${permDeleteTarget?.label} "${permDeleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        busy={busy}
        onConfirm={() => void confirmPermanentDelete()}
        onCancel={() => setPermDeleteTarget(null)}
      />
    </div>
  );
}
