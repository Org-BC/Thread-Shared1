import type { InventoryItem, ItemPatch, NewItem } from '../types';

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    let body: { error?: string; fields?: Record<string, string> } = {};
    try {
      body = await res.json();
    } catch {
      /* no JSON body */
    }
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status, body.fields);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  listItems: () => request<InventoryItem[]>('/api/items'),
  createItem: (item: NewItem) => request<InventoryItem>('/api/items', { method: 'POST', body: JSON.stringify(item) }),
  updateItem: (id: string, patch: ItemPatch) =>
    request<InventoryItem>(`/api/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteItem: (id: string) => request<void>(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export type Api = typeof api;
