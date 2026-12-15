import type { SortDir, SortKey } from '../lib/filterSort';
import type { EditableField, InventoryItem } from '../types';
import EditableCell from './EditableCell';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'sku', label: 'SKU' },
  { key: 'name', label: 'Name' },
  { key: 'category', label: 'Category' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'reorderLevel', label: 'Reorder level' },
  { key: 'unitPrice', label: 'Unit price' },
  { key: 'status', label: 'Status' },
  { key: 'lastUpdated', label: 'Last updated' },
];

interface Props {
  items: InventoryItem[];
  sortKey: SortKey | null;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  onEdit: (item: InventoryItem, field: EditableField, value: string | number) => Promise<void>;
  onDelete: (item: InventoryItem) => void;
}

const rowClass = (s: InventoryItem['status']) =>
  s === 'Low Stock' ? 'row-low' : s === 'Out of Stock' ? 'row-out' : '';

export default function InventoryTable({ items, sortKey, sortDir, onSort, onEdit, onDelete }: Props) {
  return (
    <table>
      <thead>
        <tr>
          {COLUMNS.map((c) => {
            const active = sortKey === c.key;
            return (
              <th
                key={c.key}
                scope="col"
                aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                <button type="button" className="sort-btn" onClick={() => onSort(c.key)}>
                  {c.label}
                  {active && <span aria-hidden="true"> {sortDir === 'asc' ? '▲' : '▼'}</span>}
                </button>
              </th>
            );
          })}
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? (
          <tr>
            <td colSpan={COLUMNS.length + 1}>No items match</td>
          </tr>
        ) : (
          items.map((item) => (
            <tr key={item.id} className={rowClass(item.status)} data-testid={`row-${item.sku}`}>
              <td>{item.sku}</td>
              <EditableCell field="name" label="Name" value={item.name} onSave={(f, v) => onEdit(item, f, v)} />
              <td>{item.category}</td>
              <EditableCell field="quantity" label="Quantity" value={item.quantity} onSave={(f, v) => onEdit(item, f, v)} />
              <EditableCell field="reorderLevel" label="Reorder level" value={item.reorderLevel} onSave={(f, v) => onEdit(item, f, v)} />
              <EditableCell field="unitPrice" label="Unit price" value={item.unitPrice} onSave={(f, v) => onEdit(item, f, v)} />
              <td>
                <span className={`badge ${rowClass(item.status)}`}>{item.status}</span>
              </td>
              <td>{new Date(item.lastUpdated).toLocaleString()}</td>
              <td>
                <button type="button" onClick={() => onDelete(item)} aria-label={`Delete ${item.name}`}>
                  Delete
                </button>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
