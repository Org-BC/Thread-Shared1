import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { CATEGORIES, type InventoryItem, type NewItem } from '../types';
import { parseNumber, validateNewItem } from '../utils/validation';
import styles from './InventoryTable.module.css';

interface Props {
  onCreate: (item: NewItem) => Promise<InventoryItem>;
}

const empty = { sku: '', name: '', category: '', quantity: '', reorderLevel: '', unitPrice: '' };

export default function AddItemForm({ onCreate }: Props) {
  const [values, setValues] = useState(empty);
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const draft = {
    sku: values.sku,
    name: values.name,
    category: values.category,
    quantity: parseNumber(values.quantity),
    reorderLevel: parseNumber(values.reorderLevel),
    unitPrice: parseNumber(values.unitPrice),
  };
  const errors = validateNewItem(draft);
  const invalid = Object.keys(errors).length > 0;
  const show = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setTouched(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    setServerError(null);
    try {
      await onCreate({ ...draft, sku: draft.sku.trim(), name: draft.name.trim(), category: draft.category as NewItem['category'] });
      setValues(empty);
      setTouched(false);
    } catch (err) {
      const fields = err instanceof ApiError ? Object.values(err.fields) : [];
      setServerError([err instanceof Error ? err.message : 'Could not add item', ...fields].join(': '));
    }
  };

  const field = (k: keyof typeof empty, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} value={values[k]} onChange={set(k)} aria-invalid={show(k) ? true : undefined} step={k === 'unitPrice' ? 'any' : undefined} />
      {show(k) && <span role="alert" className={styles.error}>{show(k)}</span>}
    </label>
  );

  return (
    <form className={styles.form} onSubmit={submit} aria-label="Add item" noValidate>
      {field('sku', 'SKU')}
      {field('name', 'Item name')}
      <label>
        Category
        <select value={values.category} onChange={set('category')}>
          <option value="">Select…</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {show('category') && <span role="alert" className={styles.error}>{show('category')}</span>}
      </label>
      {field('quantity', 'New quantity', 'number')}
      {field('reorderLevel', 'New reorder level', 'number')}
      {field('unitPrice', 'New unit price', 'number')}
      <button type="submit" disabled={invalid}>
        Save
      </button>
      {serverError && <div role="alert" className={styles.error}>{serverError}</div>}
    </form>
  );
}
