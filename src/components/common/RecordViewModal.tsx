import { X } from 'lucide-react';

interface ViewField {
  label: string;
  value: string | string[] | null | undefined;
}

interface RecordViewModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  fields: ViewField[];
  onClose: () => void;
  onEdit?: () => void;
}

export function RecordViewModal({
  open,
  title,
  subtitle,
  fields,
  onClose,
  onEdit,
}: RecordViewModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="view-modal-title">
      <div className="modal-card view-modal-card">
        <div className="modal-header">
          <div>
            <h3 id="view-modal-title" style={{ margin: 0 }}>
              {title}
            </h3>
            {subtitle && <p className="muted-sm">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body view-modal-body">
          {fields.map((field) => {
            const val = field.value;
            const isEmpty = Array.isArray(val) ? val.length === 0 : !val;
            if (isEmpty) return null;

            return (
              <div key={field.label} className="view-field-row">
                <span className="view-field-label">{field.label}</span>
                {Array.isArray(val) ? (
                  <ul className="bullet-list" style={{ marginTop: '0.2rem' }}>
                    {val.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="view-field-val">{val}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="modal-footer">
          {onEdit && (
            <button type="button" className="btn btn-primary" onClick={onEdit}>
              Edit Record
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
