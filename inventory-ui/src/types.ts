export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  reorderLevel: number;
  unitPrice: number;
  status: StockStatus;
  lastUpdated: string;
}

export type NewItemInput = Pick<
  InventoryItem,
  'sku' | 'name' | 'category' | 'quantity' | 'reorderLevel' | 'unitPrice'
>;

export type EditableField = 'name' | 'quantity' | 'reorderLevel' | 'unitPrice';
