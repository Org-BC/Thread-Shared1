import type { InventoryItem } from '../types';

export type SortKey = 'sku' | 'name' | 'category' | 'quantity' | 'reorderLevel' | 'unitPrice' | 'status' | 'lastUpdated';
export interface Sort {
  key: SortKey;
  dir: 'asc' | 'desc';
}

const NUMERIC: SortKey[] = ['quantity', 'reorderLevel', 'unitPrice'];

export function nextSort(current: Sort | null, key: SortKey): Sort {
  return current?.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' };
}

function compare(a: InventoryItem, b: InventoryItem, key: SortKey): number {
  if (NUMERIC.includes(key)) return (a[key] as number) - (b[key] as number);
  if (key === 'lastUpdated') return Date.parse(a.lastUpdated) - Date.parse(b.lastUpdated);
  return String(a[key]).toLowerCase().localeCompare(String(b[key]).toLowerCase());
}

export function visibleItems(items: InventoryItem[], search: string, lowOnly: boolean, sort: Sort | null): InventoryItem[] {
  const q = search.trim().toLowerCase();
  let rows = items.filter(
    (i) =>
      (!q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)) &&
      (!lowOnly || i.status === 'Low Stock' || i.status === 'Out of Stock'),
  );
  if (sort) {
    const sign = sort.dir === 'asc' ? 1 : -1;
    rows = [...rows].sort((a, b) => sign * compare(a, b, sort.key));
  }
  return rows;
}
