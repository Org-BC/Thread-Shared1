import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ApiError, type Api } from './api/client';
import type { InventoryItem } from './types';
import { itemsToCsv } from './utils/csv';

const mk = (o: Partial<InventoryItem>): InventoryItem => ({
  id: 'id',
  sku: 'SKU',
  name: 'Name',
  category: 'Toys',
  quantity: 10,
  reorderLevel: 5,
  unitPrice: 1,
  status: 'In Stock',
  lastUpdated: '2024-06-01T09:00:00.000Z',
  ...o,
});

const A = mk({ id: 'a', sku: 'ELEC-001', name: 'Laptop', category: 'Electronics', quantity: 20, unitPrice: 1299 });
const B = mk({ id: 'b', sku: 'TOYS-001', name: 'Robot', quantity: 3, status: 'Low Stock', unitPrice: 25.5 });
const C = mk({ id: 'c', sku: 'FURN-001', name: 'Chair, "big"', category: 'Furniture', quantity: 0, status: 'Out of Stock', unitPrice: 100 });

let api: { [K in keyof Api]: ReturnType<typeof vi.fn> };

beforeEach(() => {
  api = {
    listItems: vi.fn().mockResolvedValue([A, B, C]),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn().mockResolvedValue(undefined),
  };
});

const setup = async () => {
  const user = userEvent.setup();
  render(<App api={api as unknown as Api} />);
  await screen.findByText('Laptop');
  return user;
};
const bodyRows = () => screen.getAllByRole('row').slice(1);
const skus = () => bodyRows().map((r) => within(r).getAllByRole('cell')[1].textContent);

describe('display', () => {
  it('shows columns, currency, status labels and highlight', async () => {
    await setup();
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent?.replace(/[▲▼]/g, '').trim());
    expect(headers).toEqual(['Select', 'SKU', 'Name', 'Category', 'Quantity', 'Reorder Level', 'Unit Price', 'Status', 'Last Updated', 'Actions']);
    expect(screen.getByText('$1,299.00')).toBeInTheDocument();
    expect(screen.getByText('Low Stock')).toBeInTheDocument();
    expect(screen.getByText('Out of Stock').closest('tr')!.className).toMatch(/out/);
  });
  it('shows loading, then empty state', async () => {
    api.listItems.mockResolvedValue([]);
    render(<App api={api as unknown as Api} />);
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(await screen.findByText('No items found')).toBeInTheDocument();
  });
  it('shows error with Retry', async () => {
    api.listItems.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    render(<App api={api as unknown as Api} />);
    expect(await screen.findByText('boom')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Laptop')).toBeInTheDocument();
    expect(api.listItems).toHaveBeenCalledTimes(2);
  });
});

describe('inline edit', () => {
  it('saves with Enter and shows returned values', async () => {
    api.updateItem.mockResolvedValue({ ...A, quantity: 2, status: 'Low Stock' });
    const user = await setup();
    await user.dblClick(screen.getByText('20'));
    const input = screen.getByLabelText('Quantity for Laptop');
    expect(input).toHaveValue('20');
    await user.clear(input);
    await user.type(input, '2{Enter}');
    expect(api.updateItem).toHaveBeenCalledWith('a', { quantity: 2 });
    expect(await screen.findAllByText('Low Stock')).toHaveLength(2);
  });
  it('opens with Enter key and cancels with Esc', async () => {
    const user = await setup();
    screen.getByText('20').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Quantity for Laptop')).toBeNull();
    expect(api.updateItem).not.toHaveBeenCalled();
  });
  it.each([
    ['Quantity', '20', '-1'],
    ['Quantity', '20', '1.5'],
    ['Unit Price', '$1,299.00', '0'],
    ['Reorder Level', '5', ''],
  ])('invalid %s value %j sends no request', async (label, cell, bad) => {
    const user = await setup();
    await user.dblClick(screen.getAllByText(cell)[0]);
    const input = screen.getByLabelText(`${label} for Laptop`);
    await user.clear(input);
    if (bad) await user.type(input, bad);
    await user.type(input, '{Enter}');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(api.updateItem).not.toHaveBeenCalled();
  });
  it('rejects empty and over-long name', async () => {
    const user = await setup();
    await user.dblClick(screen.getByText('Laptop'));
    const input = screen.getByLabelText('Name for Laptop');
    await user.clear(input);
    await user.type(input, '{Enter}');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(input);
    await user.type(input, 'x'.repeat(101));
    await user.keyboard('{Enter}');
    expect(api.updateItem).not.toHaveBeenCalled();
  });
  it('restores old value and shows error when the call fails', async () => {
    api.updateItem.mockRejectedValue(new Error('server down'));
    const user = await setup();
    await user.dblClick(screen.getByText('20'));
    await user.keyboard('{Control>}a{/Control}7{Enter}');
    expect(await screen.findByText('server down')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
  });
  it('keeps SKU, category, status non-editable', async () => {
    const user = await setup();
    await user.dblClick(screen.getByText('ELEC-001'));
    await user.dblClick(screen.getByRole('cell', { name: 'Electronics' }));
    expect(screen.queryByRole('textbox', { name: /for Laptop/ })).toBeNull();
  });
});

describe('add item', () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(/^SKU/), 'NEW-1');
    await user.type(screen.getByLabelText(/^Item name/), 'Gadget');
    await user.selectOptions(screen.getByLabelText(/^Category/), 'Toys');
    await user.type(screen.getByLabelText(/^New quantity/), '4');
    await user.type(screen.getByLabelText(/^New reorder level/), '2');
    await user.type(screen.getByLabelText(/^New unit price/), '9.99');
  };
  it('disables Save until valid, then posts and shows the item', async () => {
    const created = mk({ id: 'n', sku: 'NEW-1', name: 'Gadget', quantity: 4, reorderLevel: 2, unitPrice: 9.99 });
    api.createItem.mockResolvedValue(created);
    const user = await setup();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await fill(user);
    expect(save).toBeEnabled();
    await user.click(save);
    expect(api.createItem).toHaveBeenCalledWith({ sku: 'NEW-1', name: 'Gadget', category: 'Toys', quantity: 4, reorderLevel: 2, unitPrice: 9.99 });
    expect(await screen.findByText('Gadget')).toBeInTheDocument();
  });
  it('shows inline errors for invalid values', async () => {
    const user = await setup();
    await user.type(screen.getByLabelText(/^New quantity/), '-3');
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
  it('shows a 400 error from the API', async () => {
    api.createItem.mockRejectedValue(new ApiError('Validation failed', 400, { sku: 'sku already exists' }));
    const user = await setup();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/sku already exists/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Item name/)).toHaveValue('Gadget');
    expect(screen.getByLabelText(/^New quantity/)).toHaveValue(4);
  });
});

describe('delete', () => {
  const confirmBtn = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' });
  it('deletes a single row after confirmation', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: 'Delete Laptop' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Delete Laptop?');
    await user.click(confirmBtn());
    expect(api.deleteItem).toHaveBeenCalledWith('a');
    await waitFor(() => expect(screen.queryByText('Laptop')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('sends nothing when cancelled', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: 'Delete Laptop' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.deleteItem).not.toHaveBeenCalled();
  });
  it('closes on Esc and returns focus to the opening button', async () => {
    const user = await setup();
    const opener = screen.getByRole('button', { name: 'Delete Laptop' });
    await user.click(opener);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    expect(api.deleteItem).not.toHaveBeenCalled();
  });
  it('hides Delete selected without a selection; select-all selects visible rows', async () => {
    const user = await setup();
    expect(screen.queryByRole('button', { name: 'Delete selected' })).toBeNull();
    expect(screen.queryByText(/ selected$/)).toBeNull();
    await user.type(screen.getByLabelText('Search'), 'o'); // Laptop, Robot
    await user.click(screen.getByLabelText('Select all visible items'));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete selected' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Delete 2 selected items?');
    await user.click(confirmBtn());
    expect(api.deleteItem).toHaveBeenCalledTimes(2);
  });
  it('shows the selected count and a mixed header checkbox', async () => {
    const user = await setup();
    const header = screen.getByLabelText('Select all visible items') as HTMLInputElement;
    await user.click(screen.getByLabelText('Select Laptop'));
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(header.indeterminate).toBe(true);
    expect(header.checked).toBe(false);
    await user.click(header);
    expect(header.indeterminate).toBe(false);
    expect(header.checked).toBe(true);
    expect(screen.getByText('3 selected')).toBeInTheDocument();
    await user.click(header);
    expect(screen.queryByRole('button', { name: 'Delete selected' })).toBeNull();
  });
  it('shows Showing X of Y and keeps it right after filter and delete', async () => {
    const user = await setup();
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Low stock only'));
    expect(screen.getByText('Showing 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Robot' }));
    await user.click(confirmBtn());
    expect(await screen.findByText('Showing 1 of 2')).toBeInTheDocument();
  });
  it('keeps failed rows selected and names their SKUs', async () => {
    api.deleteItem.mockImplementation((id: string) => (id === 'b' ? Promise.reject(new Error('x')) : Promise.resolve()));
    const user = await setup();
    await user.click(screen.getByLabelText('Select Laptop'));
    await user.click(screen.getByLabelText('Select Robot'));
    await user.click(screen.getByRole('button', { name: 'Delete selected' }));
    await user.click(confirmBtn());
    expect(await screen.findByText(/Could not delete: TOYS-001/)).toBeInTheDocument();
    expect(screen.queryByText('Laptop')).toBeNull();
    expect(screen.getByLabelText('Select Robot')).toBeChecked();
  });
});

describe('search, sort, filter', () => {
  it('searches name or SKU case-insensitively and trimmed', async () => {
    const user = await setup();
    await user.type(screen.getByLabelText('Search'), '  toys-001 ');
    expect(skus()).toEqual(['TOYS-001']);
    await user.clear(screen.getByLabelText('Search'));
    await user.type(screen.getByLabelText('Search'), 'LAP');
    expect(skus()).toEqual(['ELEC-001']);
  });
  it('sorts asc then desc, numerically', async () => {
    const user = await setup();
    expect(skus()).toEqual(['ELEC-001', 'TOYS-001', 'FURN-001']);
    await user.click(screen.getByRole('button', { name: /^Quantity/ }));
    expect(skus()).toEqual(['FURN-001', 'TOYS-001', 'ELEC-001']);
    await user.click(screen.getByRole('button', { name: /^Quantity/ }));
    expect(skus()).toEqual(['ELEC-001', 'TOYS-001', 'FURN-001']);
    await user.click(screen.getByRole('button', { name: /^SKU/ }));
    expect(skus()).toEqual(['ELEC-001', 'FURN-001', 'TOYS-001']);
  });
  it('low-stock filter combines with search', async () => {
    const user = await setup();
    await user.click(screen.getByLabelText('Low stock only'));
    expect(skus()).toEqual(['TOYS-001', 'FURN-001']);
    await user.type(screen.getByLabelText('Search'), 'robot');
    expect(skus()).toEqual(['TOYS-001']);
  });
});

describe('CSV export', () => {
  it('escapes commas, quotes and line breaks per RFC 4180', () => {
    const multi = mk({ id: 'm', sku: 'M-1', name: 'Line\nbreak' });
    expect(itemsToCsv([C, A, multi])).toBe(
      'SKU,Name,Category,Quantity,Reorder Level,Unit Price,Status,Last Updated\r\n' +
        'FURN-001,"Chair, ""big""",Furniture,0,5,100,Out of Stock,2024-06-01T09:00:00.000Z\r\n' +
        'ELEC-001,Laptop,Electronics,20,5,1299,In Stock,2024-06-01T09:00:00.000Z\r\n' +
        'M-1,"Line\nbreak",Toys,10,5,1,In Stock,2024-06-01T09:00:00.000Z\r\n',
    );
  });
  it.each(['=', '+', '-', '@'])('prefixes a cell starting with %s with a single quote', (ch) => {
    const row = itemsToCsv([mk({ name: `${ch}SUM(A1)` })]).split('\r\n')[1];
    expect(row).toBe(`SKU,'${ch}SUM(A1),Toys,10,5,1,In Stock,2024-06-01T09:00:00.000Z`);
  });
  it('prefixes then quotes a formula cell that also has a comma', () => {
    expect(itemsToCsv([mk({ name: '=1,2' })])).toContain(`"'=1,2"`);
  });
  it('exports only visible rows as inventory.csv and disables when none', async () => {
    let captured: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((captured = b), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    let filename = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download;
    });
    const user = await setup();
    await user.type(screen.getByLabelText('Search'), 'robot');
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(filename).toBe('inventory.csv');
    const text = await captured!.text();
    expect(text.trim().split('\r\n')).toHaveLength(2);
    expect(text).toContain('TOYS-001');
    expect(text).not.toContain('ELEC-001');
    await user.clear(screen.getByLabelText('Search'));
    await user.type(screen.getByLabelText('Search'), 'zzz');
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });
});
