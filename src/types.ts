export const CATEGORIES = ['Electronics', 'Furniture', 'Clothing', 'Grocery', 'Toys'] as const;
export type Category = (typeof CATEGORIES)[number];
export type Status = 'In Stock' | 'Low Stock' | 'Out of Stock';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: Category;
  quantity: number;
  reorderLevel: number;
  unitPrice: number;
  status: Status;
  lastUpdated: string;
}

export type NewItem = Pick<InventoryItem, 'sku' | 'name' | 'category' | 'quantity' | 'reorderLevel' | 'unitPrice'>;
export type EditableField = 'name' | 'quantity' | 'reorderLevel' | 'unitPrice';
export type ItemPatch = Partial<Pick<InventoryItem, EditableField>>;
