import { useState } from 'react';
import type { EditableField } from '../types';
import { validateCount, validatePrice, validateText } from '../lib/validate';

interface Props {
  field: EditableField;
  label: string;
  value: string | number;
  onSave: (field: EditableField, value: string | number) => Promise<void>;
}

function validate(field: EditableField, raw: string): string | null {
  if (field === 'name') return validateText(raw, 'Name');
  if (field === 'unitPrice') return validatePrice(raw, 'Unit price');
  return validateCount(raw, field === 'quantity' ? 'Quantity' : 'Reorder level');
}

export default function EditableCell({ field, label, value, onSave }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const open = () => {
    setDraft(String(value));
    setError(null);
    setEditing(true);
  };
  const close = () => {
    setEditing(false);
    setError(null);
  };

  const commit = async () => {
    const err = validate(field, draft);
    if (err) {
      setError(err);
      return;
    }
    const parsed = field === 'name' ? draft.trim() : Number(draft.trim());
    if (parsed === value) {
      close();
      return;
    }
    close();
    await onSave(field, parsed);
  };

  if (!editing) {
    return (
      <td
        className="editable"
        tabIndex={0}
        aria-label={`Edit ${label}: ${value}`}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter') open();
        }}
      >
        {field === 'unitPrice' ? Number(value).toFixed(2) : value}
      </td>
    );
  }

  return (
    <td className="editing">
      <input
        autoFocus
        aria-label={`New ${label}`}
        aria-invalid={error ? true : undefined}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      />
      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
    </td>
  );
}
