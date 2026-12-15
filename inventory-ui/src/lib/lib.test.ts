import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../types';
import { CSV_COLUMNS, escapeCsvValue, toCsv } from './csv';
import { filterItems, sortItems } from './filterSort';

const mk = (o: Partial<InventoryItem>): InventoryItem => ({
  id: '1', sku: 'A-1', name: 'Alpha', category: 'Cat', quantity: 5, reorderLevel: 2,
  unitPrice: 1, status: 'In Stock', lastUpdated: '2025-01-01T00:00:00.000Z', ...o,
});

describe('filterItems', () => {
  const items = [mk({ id: '1' }), mk({ id: '2', sku: 'B-2', name: 'Beta', category: 'Tools' })];
  it('matches sku, name, category case-insensitively', () => {
    expect(filterItems(items, 'beta')).toHaveLength(1);
    expect(filterItems(items, 'TOOLS')).toHaveLength(1);
    expect(filterItems(items, 'a-1')).toHaveLength(1);
    expect(filterItems(items, '')).toHaveLength(2);
    expect(filterItems(items, 'zzz')).toHaveLength(0);
  });
});

describe('sortItems', () => {
  const items = [mk({ id: '1', quantity: 10, name: 'b' }), mk({ id: '2', quantity: 2, name: 'a' })];
  it('sorts numbers numerically', () => {
    expect(sortItems(items, 'quantity', 'asc').map((i) => i.id)).toEqual(['2', '1']);
    expect(sortItems(items, 'quantity', 'desc').map((i) => i.id)).toEqual(['1', '2']);
  });
  it('sorts strings', () => {
    expect(sortItems(items, 'name', 'asc').map((i) => i.name)).toEqual(['a', 'b']);
  });
});

describe('csv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(escapeCsvValue('a,b')).toBe('"a,b"');
    expect(escapeCsvValue('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvValue('a\nb')).toBe('"a\nb"');
  });
  it('prefixes formula characters', () => {
    for (const c of ['=', '+', '-', '@']) expect(escapeCsvValue(`${c}1`)).toBe(`'${c}1`);
    expect(escapeCsvValue('\tx')).toBe("'\tx");
    expect(escapeCsvValue(-5)).toBe('-5');
  });
  it('builds header and rows', () => {
    const lines = toCsv([mk({})]).trim().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(2);
  });
});
