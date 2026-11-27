export interface Product {
  id: number;
  name: string;
  sku: string;
  description: string;
  price: number;
  stock_level: number;
  is_active: boolean;
}

/** Stock at or below this level is flagged as "low" in the UI. */
export const LOW_STOCK_THRESHOLD = 5;
