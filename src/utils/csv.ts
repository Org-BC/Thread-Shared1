import type { InventoryItem } from '../types';

const COLUMNS: [string, keyof InventoryItem][] = [
  ['SKU', 'sku'],
  ['Name', 'name'],
  ['Category', 'category'],
  ['Quantity', 'quantity'],
  ['Reorder Level', 'reorderLevel'],
  ['Unit Price', 'unitPrice'],
  ['Status', 'status'],
  ['Last Updated', 'lastUpdated'],
];

function escapeField(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function itemsToCsv(items: InventoryItem[]): string {
  const lines = [COLUMNS.map(([h]) => escapeField(h)).join(',')];
  for (const item of items) lines.push(COLUMNS.map(([, key]) => escapeField(item[key])).join(','));
  return lines.join('\r\n') + '\r\n';
}

export function downloadCsv(items: InventoryItem[], filename = 'inventory.csv') {
  const blob = new Blob([itemsToCsv(items)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
