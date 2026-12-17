import type { EditableField, InventoryItem } from '../types';
import { nextSort, type Sort, type SortKey } from '../utils/view';
import EditableCell from './EditableCell';
import styles from './InventoryTable.module.css';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const SORTABLE: [SortKey, string][] = [
  ['sku', 'SKU'],
  ['name', 'Name'],
  ['category', 'Category'],
  ['quantity', 'Quantity'],
  ['reorderLevel', 'Reorder Level'],
  ['unitPrice', 'Unit Price'],
  ['status', 'Status'],
  ['lastUpdated', 'Last Updated'],
];

interface Props {
  rows: InventoryItem[];
  selected: Set<string>;
  sort: Sort | null;
  onSortChange: (s: Sort) => void;
  onToggle: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
  onEdit: (item: InventoryItem, field: EditableField, value: string | number) => Promise<void>;
  onDelete: (item: InventoryItem) => void;
}

export default function InventoryTable({ rows, selected, sort, onSortChange, onToggle, onToggleAll, onEdit, onDelete }: Props) {
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someSelected = !allSelected && rows.some((r) => selected.has(r.id));
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">
            <input
              type="checkbox"
              aria-label="Select all visible items"
              checked={allSelected}
              ref={(el) => {
                if (el) el.indeterminate = someSelected;
              }}
              onChange={(e) => onToggleAll(e.target.checked)}
            />
            <span> Select</span>
          </th>
          {SORTABLE.map(([key, label]) => (
            <th
              key={key}
              scope="col"
              aria-sort={sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
            >
              <button type="button" className={styles.sortButton} onClick={() => onSortChange(nextSort(sort, key))}>
                {label}
                {sort?.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </button>
            </th>
          ))}
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((item) => {
          const cls = item.status === 'Out of Stock' ? styles.out : item.status === 'Low Stock' ? styles.low : undefined;
          return (
            <tr key={item.id} className={cls}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Select ${item.name}`}
                  checked={selected.has(item.id)}
                  onChange={() => onToggle(item.id)}
                />
              </td>
              <td>{item.sku}</td>
              <EditableCell field="name" label="Name" itemName={item.name} value={item.name} display={item.name} onSave={(v) => onEdit(item, 'name', v)} />
              <td>{item.category}</td>
              <EditableCell field="quantity" label="Quantity" itemName={item.name} value={item.quantity} display={String(item.quantity)} onSave={(v) => onEdit(item, 'quantity', v)} />
              <EditableCell field="reorderLevel" label="Reorder Level" itemName={item.name} value={item.reorderLevel} display={String(item.reorderLevel)} onSave={(v) => onEdit(item, 'reorderLevel', v)} />
              <EditableCell field="unitPrice" label="Unit Price" itemName={item.name} value={item.unitPrice} display={money.format(item.unitPrice)} onSave={(v) => onEdit(item, 'unitPrice', v)} />
              <td>
                <span className={styles.badge}>{item.status}</span>
              </td>
              <td>{new Date(item.lastUpdated).toLocaleString()}</td>
              <td>
                <button type="button" aria-label={`Delete ${item.name}`} onClick={() => onDelete(item)}>
                  Delete
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
