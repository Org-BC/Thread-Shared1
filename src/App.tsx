import { useCallback, useEffect, useMemo, useState } from 'react';
import { api as defaultApi, type Api } from './api/client';
import AddItemForm from './components/AddItemForm';
import ConfirmDialog from './components/ConfirmDialog';
import InventoryTable from './components/InventoryTable';
import styles from './components/InventoryTable.module.css';
import type { EditableField, InventoryItem, NewItem } from './types';
import { downloadCsv } from './utils/csv';
import { visibleItems, type Sort } from './utils/view';

export default function App({ api = defaultApi }: { api?: Api }) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [sort, setSort] = useState<Sort | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<InventoryItem[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await api.listItems());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load items');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => visibleItems(items, search, lowOnly, sort), [items, search, lowOnly, sort]);

  const edit = async (item: InventoryItem, field: EditableField, value: string | number) => {
    const updated = await api.updateItem(item.id, { [field]: value });
    setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const create = async (data: NewItem) => {
    const created = await api.createItem(data);
    setItems((prev) => [...prev, created]);
    return created;
  };

  const remove = async (targets: InventoryItem[]) => {
    setPendingDelete(null);
    if (targets.length === 0) return;
    setDeleteError(null);
    const results = await Promise.allSettled(targets.map((t) => api.deleteItem(t.id)));
    const ok = new Set<string>();
    const failed: string[] = [];
    results.forEach((r, i) => (r.status === 'fulfilled' ? ok.add(targets[i].id) : failed.push(targets[i].sku)));
    setItems((prev) => prev.filter((i) => !ok.has(i.id)));
    setSelected((prev) => new Set([...prev].filter((id) => !ok.has(id))));
    if (failed.length) setDeleteError(`Could not delete: ${failed.join(', ')}`);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const toggleAll = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      rows.forEach((r) => (checked ? next.add(r.id) : next.delete(r.id)));
      return next;
    });

  const selectedItems = items.filter((i) => selected.has(i.id));

  return (
    <main>
      <h1>Inventory Stock Tracker</h1>
      <AddItemForm onCreate={create} />
      <div className={styles.toolbar}>
        <label>
          Search{' '}
          <input type="search" placeholder="Name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only
        </label>
        {selectedItems.length > 0 && (
          <>
            <span role="status">{selectedItems.length} selected</span>
            <button type="button" onClick={() => setPendingDelete(selectedItems)}>
              Delete selected
            </button>
          </>
        )}
        <button type="button" onClick={() => downloadCsv(rows)} disabled={rows.length === 0}>
          Export CSV
        </button>
      </div>
      {deleteError && <div role="alert" className={styles.error}>{deleteError}</div>}
      {loading ? (
        <p role="status">Loading…</p>
      ) : loadError ? (
        <div role="alert">
          <p className={styles.error}>{loadError}</p>
          <button type="button" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <InventoryTable
            rows={rows}
            selected={selected}
            sort={sort}
            onSortChange={setSort}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onEdit={edit}
            onDelete={(item) => setPendingDelete([item])}
          />
          {rows.length === 0 && <p>No items found</p>}
          <p>
            Showing {rows.length} of {items.length}
          </p>
        </>
      )}
      {pendingDelete && (
        <ConfirmDialog
          title={pendingDelete.length === 1 ? `Delete ${pendingDelete[0].name}?` : `Delete ${pendingDelete.length} selected items?`}
          onConfirm={() => void remove(pendingDelete)}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </main>
  );
}
