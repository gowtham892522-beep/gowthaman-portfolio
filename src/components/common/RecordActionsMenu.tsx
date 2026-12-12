import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileSearch,
  MoreVertical,
  Trash2,
} from 'lucide-react';

interface RecordActionsMenuProps {
  isPublished?: boolean;
  onView?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePublish?: () => void;
  onDuplicate?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function RecordActionsMenu({
  isPublished,
  onView,
  onEdit,
  onDelete,
  onTogglePublish,
  onDuplicate,
  onMoveUp,
  onMoveDown,
}: RecordActionsMenuProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="record-actions-wrap">
      <div className="admin-item-actions desktop-actions-bar">
        {onView && (
          <button type="button" className="icon-btn" onClick={onView} title="View details" aria-label="View details">
            <FileSearch size={15} />
          </button>
        )}
        {onMoveUp && (
          <button type="button" className="icon-btn" onClick={onMoveUp} title="Move up" aria-label="Move up">
            <ArrowUp size={15} />
          </button>
        )}
        {onMoveDown && (
          <button type="button" className="icon-btn" onClick={onMoveDown} title="Move down" aria-label="Move down">
            <ArrowDown size={15} />
          </button>
        )}
        {onTogglePublish && (
          <button
            type="button"
            className="icon-btn"
            onClick={onTogglePublish}
            title={isPublished ? 'Unpublish' : 'Publish'}
            aria-label={isPublished ? 'Unpublish' : 'Publish'}
          >
            {isPublished ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
        {onDuplicate && (
          <button type="button" className="icon-btn" onClick={onDuplicate} title="Duplicate" aria-label="Duplicate">
            <Copy size={15} />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={onEdit} title="Edit" aria-label="Edit">
          <Edit3 size={15} />
        </button>
        <button
          type="button"
          className="icon-btn text-danger"
          onClick={onDelete}
          title="Delete (Move to Trash)"
          aria-label="Delete"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="mobile-actions-menu-wrap">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setMobileMenuOpen((o) => !o)}
          aria-expanded={mobileMenuOpen}
          aria-label="Record actions"
        >
          <MoreVertical size={15} />
          <span>Actions</span>
        </button>

        {mobileMenuOpen && (
          <div className="mobile-actions-dropdown card" role="menu">
            {onView && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onView();
                }}
              >
                <FileSearch size={14} /> View Details
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMobileMenuOpen(false);
                onEdit();
              }}
            >
              <Edit3 size={14} /> Edit
            </button>
            {onTogglePublish && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onTogglePublish();
                }}
              >
                {isPublished ? <EyeOff size={14} /> : <Eye size={14} />}
                {isPublished ? ' Unpublish' : ' Publish'}
              </button>
            )}
            {onDuplicate && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onDuplicate();
                }}
              >
                <Copy size={14} /> Duplicate
              </button>
            )}
            {onMoveUp && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onMoveUp();
                }}
              >
                <ArrowUp size={14} /> Move Up
              </button>
            )}
            {onMoveDown && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onMoveDown();
                }}
              >
                <ArrowDown size={14} /> Move Down
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="text-danger"
              onClick={() => {
                setMobileMenuOpen(false);
                onDelete();
              }}
            >
              <Trash2 size={14} /> Delete (Trash)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
