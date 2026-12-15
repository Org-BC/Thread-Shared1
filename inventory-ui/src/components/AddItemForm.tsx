import { useState, type FormEvent } from 'react';
import type { NewItemInput } from '../types';
import { validateCount, validatePrice, validateText } from '../lib/validate';

interface Props {
  onAdd: (input: NewItemInput) => Promise<void>;
}

const empty = { sku: '', name: '', category: '', quantity: '', reorderLevel: '', unitPrice: '' };
type Form = typeof empty;

export default function AddItemForm({ onAdd }: Props) {
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Partial<Record<keyof Form, string>> = {};
    const check = (k: keyof Form, r: string | null) => {
      if (r) errs[k] = r;
    };
    check('sku', validateText(form.sku, 'SKU'));
    check('name', validateText(form.name, 'Name'));
    check('category', validateText(form.category, 'Category'));
    check('quantity', validateCount(form.quantity, 'Quantity'));
    check('reorderLevel', validateCount(form.reorderLevel, 'Reorder level'));
    check('unitPrice', validatePrice(form.unitPrice, 'Unit price'));
    setErrors(errs);
    setApiError(null);
    if (Object.keys(errs).length) return;
    try {
      await onAdd({
        sku: form.sku.trim(),
        name: form.name.trim(),
        category: form.category.trim(),
        quantity: Number(form.quantity),
        reorderLevel: Number(form.reorderLevel),
        unitPrice: Number(form.unitPrice),
      });
      setForm(empty);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not add item');
    }
  };

  const field = (k: keyof Form, label: string) => (
    <div className="form-field">
      <label htmlFor={`add-${k}`}>{label}</label>
      <input id={`add-${k}`} value={form[k]} onChange={set(k)} aria-invalid={errors[k] ? true : undefined} />
      {errors[k] && <span className="field-error">{errors[k]}</span>}
    </div>
  );

  return (
    <form className="add-form" onSubmit={submit} noValidate aria-label="Add item">
      {field('sku', 'SKU')}
      {field('name', 'Name')}
      {field('category', 'Category')}
      {field('quantity', 'Quantity')}
      {field('reorderLevel', 'Reorder level')}
      {field('unitPrice', 'Unit price')}
      <button type="submit">Add item</button>
      {apiError && (
        <div className="field-error" role="alert">
          {apiError}
        </div>
      )}
    </form>
  );
}
