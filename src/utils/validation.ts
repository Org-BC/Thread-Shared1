import type { EditableField, NewItem } from '../types';
import { CATEGORIES } from '../types';

const nonNegInt = (v: number) => Number.isInteger(v) && v >= 0;

/** Returns an error message for an editable field value, or null if valid. */
export function validateField(field: EditableField | 'sku', value: unknown): string | null {
  switch (field) {
    case 'name': {
      const t = String(value ?? '').trim();
      return t.length >= 1 && t.length <= 100 ? null : 'Name must be 1-100 characters';
    }
    case 'sku': {
      const t = String(value ?? '').trim();
      return t.length >= 1 && t.length <= 30 ? null : 'SKU must be 1-30 characters';
    }
    case 'quantity':
      return typeof value === 'number' && nonNegInt(value) ? null : 'Quantity must be a whole number, 0 or more';
    case 'reorderLevel':
      return typeof value === 'number' && nonNegInt(value) ? null : 'Reorder level must be a whole number, 0 or more';
    case 'unitPrice':
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? null : 'Unit price must be greater than 0';
  }
}

/** Parses text from an input; empty or non-numeric text becomes NaN. */
export function parseNumber(text: string): number {
  return text.trim() === '' ? NaN : Number(text);
}

export function validateNewItem(item: Partial<Record<keyof NewItem, unknown>>): Partial<Record<keyof NewItem, string>> {
  const errors: Partial<Record<keyof NewItem, string>> = {};
  for (const f of ['sku', 'name', 'quantity', 'reorderLevel', 'unitPrice'] as const) {
    const msg = validateField(f, item[f]);
    if (msg) errors[f] = msg;
  }
  if (!CATEGORIES.includes(item.category as (typeof CATEGORIES)[number])) errors.category = 'Choose a category';
  return errors;
}
