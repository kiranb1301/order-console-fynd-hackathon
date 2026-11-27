export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface Order {
  id: number;
  reference: string;
  status: string;
  status_display: string;
  total_amount: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface OrderListItem {
  id: number;
  reference: string;
  status: string;
  status_display: string;
  total_amount: string;
  created_at: string;
  updated_at: string;
  item_count: number;
}

export interface CreateOrderRequest {
  items: Array<{ product_id: number; quantity: number }>;
}

export interface TransitionOrderRequest {
  status: string;
}

export type OrderStatus = 'PLACED' | 'PACKED' | 'SHIPPED' | 'CANCELLED';

export const ORDER_STATUS_LABELS: Record<string, string> = {
  PLACED: 'Placed',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  CANCELLED: 'Cancelled',
};

export const VALID_TRANSITIONS: Record<string, string[]> = {
  PLACED: ['PACKED'],
  PACKED: ['SHIPPED'],
  SHIPPED: [],
  CANCELLED: [],
};

// Cancellation is a separate action (restores stock) and is only allowed
// from PLACED or PACKED — handled by the cancel endpoint, not here.
export const CAN_CANCEL_STATUSES: string[] = ['PLACED', 'PACKED'];