import type { InventoryItem } from '../types';

export type SortKey = keyof Omit<InventoryItem, 'id'>;
export type SortDir = 'asc' | 'desc';

export function filterItems(items: InventoryItem[], query: string): InventoryItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    [i.sku, i.name, i.category].some((v) => v.toLowerCase().includes(q)),
  );
}

export function sortItems(
  items: InventoryItem[],
  key: SortKey | null,
  dir: SortDir,
): InventoryItem[] {
  if (!key) return items;
  const sign = dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign;
    return String(x).localeCompare(String(y), undefined, { sensitivity: 'base' }) * sign;
  });
}
