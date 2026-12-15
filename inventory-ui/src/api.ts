import type { EditableField, InventoryItem, NewItemInput } from './types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const baseUrl = () => import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3002';

async function request(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data && typeof data.error === 'string') message = data.error;
    } catch {
      /* no JSON body */
    }
    throw new ApiError(message, res.status);
  }
  return res;
}

export async function listItems(): Promise<InventoryItem[]> {
  return (await request('/api/items')).json();
}

export async function createItem(input: NewItemInput): Promise<InventoryItem> {
  return (await request('/api/items', { method: 'POST', body: JSON.stringify(input) })).json();
}

export async function updateItem(
  id: string,
  patch: Partial<Record<EditableField, string | number>>,
): Promise<InventoryItem> {
  return (
    await request(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  ).json();
}

export async function deleteItem(id: string): Promise<void> {
  await request(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
