import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import type { InventoryItem } from './types';

const mk = (o: Partial<InventoryItem>): InventoryItem => ({
  id: '1', sku: 'A-1', name: 'Alpha', category: 'Cat', quantity: 50, reorderLevel: 10,
  unitPrice: 2, status: 'In Stock', lastUpdated: '2025-01-01T00:00:00.000Z', ...o,
});

let data: InventoryItem[];
const fetchMock = vi.fn();

const json = (status: number, body?: unknown) =>
  Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }));

beforeEach(() => {
  data = [
    mk({ id: '1', sku: 'A-1', name: 'Alpha' }),
    mk({ id: '2', sku: 'B-2', name: 'Beta', quantity: 3, status: 'Low Stock' }),
    mk({ id: '3', sku: 'C-3', name: 'Gamma', quantity: 0, status: 'Out of Stock' }),
  ];
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (method === 'GET') return json(200, data);
    return json(500, { error: 'unhandled' });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const calls = (method: string) =>
  fetchMock.mock.calls.filter(([, i]) => (i?.method ?? 'GET') === method);

describe('App', () => {
  it('shows loading then rows with highlighting and status text', async () => {
    render(<App />);
    expect(screen.getByText(/Loading items/)).toBeInTheDocument();
    expect(await screen.findByText('Alpha')).toBeInTheDocument();
    expect(screen.getByTestId('row-B-2')).toHaveClass('row-low');
    expect(screen.getByTestId('row-C-3')).toHaveClass('row-out');
    expect(within(screen.getByTestId('row-C-3')).getByText('Out of Stock')).toBeInTheDocument();
  });

  it('shows an error with Retry', async () => {
    fetchMock.mockImplementationOnce(() => json(500, { error: 'boom' }));
    render(<App />);
    expect(await screen.findByText(/boom/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Alpha')).toBeInTheDocument();
  });

  it('searches and sorts, with aria-sort', async () => {
    render(<App />);
    await screen.findByText('Alpha');
    await userEvent.type(screen.getByLabelText('Search'), 'zzz');
    expect(screen.getByText('No items match')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Search'));
    const header = screen.getByRole('columnheader', { name: /Quantity/ });
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'descending');
  });

  it('edits inline with a one-field PATCH and updates highlight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH')
        return json(200, mk({ id: '1', quantity: 2, status: 'Low Stock' }));
      return json(200, data);
    });
    render(<App />);
    await screen.findByText('Alpha');
    await userEvent.click(screen.getByLabelText('Edit Quantity: 50'));
    const input = screen.getByLabelText('New Quantity');
    await userEvent.clear(input);
    await userEvent.type(input, '2{Enter}');
    await waitFor(() => expect(screen.getByTestId('row-A-1')).toHaveClass('row-low'));
    expect(calls('PATCH')).toHaveLength(1);
    expect(JSON.parse(calls('PATCH')[0][1].body)).toEqual({ quantity: 2 });
  });

  it('Escape cancels, unchanged and invalid send nothing', async () => {
    render(<App />);
    await screen.findByText('Alpha');
    await userEvent.click(screen.getByLabelText('Edit Quantity: 50'));
    await userEvent.type(screen.getByLabelText('New Quantity'), '9{Escape}');
    expect(screen.getByLabelText('Edit Quantity: 50')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Edit Quantity: 50'));
    await userEvent.clear(screen.getByLabelText('New Quantity'));
    await userEvent.type(screen.getByLabelText('New Quantity'), 'abc{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number/);
    await userEvent.clear(screen.getByLabelText('New Quantity'));
    await userEvent.type(screen.getByLabelText('New Quantity'), '50{Enter}');
    expect(calls('PATCH')).toHaveLength(0);
  });

  it('restores the old value and shows the error when PATCH fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'PATCH' ? json(404, { error: 'Item not found' }) : json(200, data),
    );
    render(<App />);
    await screen.findByText('Alpha');
    await userEvent.click(screen.getByLabelText('Edit Name: Alpha'));
    await userEvent.type(screen.getByLabelText('New Name'), 'X{Enter}');
    expect(await screen.findByText('Item not found')).toBeInTheDocument();
    expect(screen.getByLabelText('Edit Name: Alpha')).toBeInTheDocument();
  });

  it('adds an item and shows a 409 message', async () => {
    fetchMock.mockImplementationOnce(() => json(200, data));
    render(<App />);
    await screen.findByText('Alpha');
    const fill = async () => {
      for (const [l, v] of [['SKU', 'N-1'], ['Name', 'Newbie'], ['Category', 'Cat'], ['Quantity', '4'], ['Reorder level', '2'], ['Unit price', '1.5']] as const) {
        const el = document.getElementById(`add-${{ SKU: 'sku', Name: 'name', Category: 'category', Quantity: 'quantity', 'Reorder level': 'reorderLevel', 'Unit price': 'unitPrice' }[l]}`)!;
        await userEvent.clear(el);
        await userEvent.type(el, v);
      }
    };
    fetchMock.mockImplementationOnce(() => json(409, { error: 'SKU already exists: N-1' }));
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
    expect(await screen.findByText('SKU already exists: N-1')).toBeInTheDocument();
    expect(document.getElementById('add-sku')).toHaveValue('N-1');

    fetchMock.mockImplementationOnce(() => json(201, mk({ id: '9', sku: 'N-1', name: 'Newbie' })));
    await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
    expect(await screen.findByText('Newbie')).toBeInTheDocument();
    expect(document.getElementById('add-sku')).toHaveValue('');
  });

  it('blocks an invalid add', async () => {
    render(<App />);
    await screen.findByText('Alpha');
    await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
    expect(screen.getByText('SKU is required')).toBeInTheDocument();
    expect(calls('POST')).toHaveLength(0);
  });

  it('deletes with confirm, keeps with cancel and on failure', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    render(<App />);
    await screen.findByText('Alpha');
    confirm.mockReturnValue(false);
    await userEvent.click(screen.getByRole('button', { name: 'Delete Alpha' }));
    expect(calls('DELETE')).toHaveLength(0);
    confirm.mockReturnValue(true);
    fetchMock.mockImplementationOnce(() => json(500, { error: 'nope' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete Alpha' }));
    expect(await screen.findByText(/Could not delete/)).toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    fetchMock.mockImplementationOnce(() => json(204));
    await userEvent.click(screen.getByRole('button', { name: 'Delete Alpha' }));
    await waitFor(() => expect(screen.queryByText('Alpha')).not.toBeInTheDocument());
  });
});
