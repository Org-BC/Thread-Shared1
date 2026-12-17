import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { EditableField } from '../types';
import { parseNumber, validateField } from '../utils/validation';
import styles from './InventoryTable.module.css';

interface Props {
  field: EditableField;
  label: string;
  itemName: string;
  value: string | number;
  display: string;
  onSave: (value: string | number) => Promise<void>;
}

export default function EditableCell({ field, label, itemName, value, display, onSave }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const saving = useRef(false);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const start = () => {
    setText(String(value));
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    if (saving.current) return;
    const parsed = field === 'name' ? text : parseNumber(text);
    const msg = validateField(field, parsed);
    if (msg) {
      setError(msg);
      return;
    }
    saving.current = true;
    try {
      await onSave(field === 'name' ? text.trim() : parsed);
      setEditing(false);
      setError(null);
    } catch (e) {
      setEditing(false);
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      saving.current = false;
    }
  };

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape') {
      setEditing(false);
      setError(null);
    }
  };

  if (editing) {
    return (
      <td>
        <input
          ref={inputRef}
          aria-label={`${label} for ${itemName}`}
          aria-invalid={error ? true : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onInputKey}
          onBlur={() => {
            if (!saving.current) {
              setEditing(false);
              setError(null);
            }
          }}
        />
        {error && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}
      </td>
    );
  }

  return (
    <td
      tabIndex={0}
      className={styles.editable}
      title="Double-click or press Enter to edit"
      onDoubleClick={start}
      onKeyDown={(e) => {
        if (e.key === 'Enter') start();
      }}
    >
      {display}
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
    </td>
  );
}
