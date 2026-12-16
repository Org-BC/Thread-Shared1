import { afterEach, expect, it, vi } from 'vitest';
import { api } from './client';

afterEach(() => vi.unstubAllGlobals());

it('uses http://localhost:3002 when VITE_API_BASE_URL is unset', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] });
  vi.stubGlobal('fetch', fetchMock);
  await api.listItems();
  expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3002/api/items');
});
