import { useCallback, useEffect, useMemo, useState } from 'react';
import { createItem, deleteItem, listItems, updateItem } from './api';
import AddItemForm from './components/AddItemForm';
import InventoryTable from './components/InventoryTable';
import { downloadCsv } from './lib/csv';
import { filterItems, sortItems, type SortDir, type SortKey } from './lib/filterSort';
import type { EditableField, InventoryItem, NewItemInput } from './types';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export default function App() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listItems());
    } catch (e) {
      setLoadError(msg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(
    () => sortItems(filterItems(items, query), sortKey, sortDir),
    [items, query, sortKey, sortDir],
  );

  const onSort = (key: SortKey) => {
    if (key === sortKey) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const onEdit = async (item: InventoryItem, field: EditableField, value: string | number) => {
    setActionError(null);
    try {
      const updated = await updateItem(item.id, { [field]: value });
      setItems((cur) => cur.map((i) => (i.id === updated.id ? updated : i)));
    } catch (e) {
      setActionError(msg(e));
    }
  };

  const onAdd = async (input: NewItemInput) => {
    const created = await createItem(input);
    setItems((cur) => [...cur, created]);
  };

  const onDelete = async (item: InventoryItem) => {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    setActionError(null);
    try {
      await deleteItem(item.id);
      setItems((cur) => cur.filter((i) => i.id !== item.id));
    } catch (e) {
      setActionError(`Could not delete: ${msg(e)}`);
    }
  };

  return (
    <main>
      <h1>Inventory Stock Tracker</h1>
      <div aria-live="polite" className="error-region">
        {actionError && <p className="banner-error">{actionError}</p>}
      </div>
      <AddItemForm onAdd={onAdd} />
      <div className="toolbar">
        <label htmlFor="search">Search</label>
        <input
          id="search"
          type="search"
          placeholder="SKU, name or category"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" disabled={shown.length === 0} onClick={() => downloadCsv(shown)}>
          Export CSV
        </button>
      </div>
      {loading ? (
        <p>Loading items…</p>
      ) : loadError ? (
        <div role="alert" className="banner-error">
          <p>Could not load items: {loadError}</p>
          <button type="button" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : (
        <InventoryTable
          items={shown}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </main>
  );
}
