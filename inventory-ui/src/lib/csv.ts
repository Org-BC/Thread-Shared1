import type { InventoryItem } from '../types';

export const CSV_COLUMNS: (keyof InventoryItem)[] = [
  'id',
  'sku',
  'name',
  'category',
  'quantity',
  'reorderLevel',
  'unitPrice',
  'status',
  'lastUpdated',
];

export function escapeCsvValue(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(items: InventoryItem[]): string {
  const rows = items.map((i) => CSV_COLUMNS.map((c) => escapeCsvValue(i[c])).join(','));
  return [CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}

export function downloadCsv(items: InventoryItem[], date = new Date()): void {
  const blob = new Blob([toCsv(items)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inventory-${date.toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
