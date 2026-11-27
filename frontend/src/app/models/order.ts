export type OrderStatus = 'PLACED' | 'PACKED' | 'SHIPPED' | 'CANCELLED';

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
  status: OrderStatus;
  status_display: string;
  total_amount: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface OrderListItem {
  id: number;
  reference: string;
  status: OrderStatus;
  status_display: string;
  total_amount: number;
  created_at: string;
  updated_at: string;
  item_count: number;
}

/** What POST /orders/create/ returns: a summary, without items or dates. */
export interface CreatedOrder {
  id: number;
  reference: string;
  status: OrderStatus;
  total_amount: number;
}

export interface CreateOrderRequest {
  items: Array<{ product_id: number; quantity: number }>;
}

export interface TransitionOrderRequest {
  status: OrderStatus;
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  CANCELLED: 'Cancelled',
};

export const STATUS_OPTIONS: OrderStatus[] = ['PLACED', 'PACKED', 'SHIPPED', 'CANCELLED'];

/** The forward-only fulfilment path, in order. */
export const FULFILMENT_STEPS: OrderStatus[] = ['PLACED', 'PACKED', 'SHIPPED'];

/**
 * UI hints only. The server is the authority and rejects invalid transitions
 * regardless of what the UI offers.
 */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  PLACED: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: null,
  CANCELLED: null,
};

export const CANCELLABLE_STATUSES: readonly OrderStatus[] = ['PLACED', 'PACKED'];

export function canCancel(status: OrderStatus): boolean {
  return CANCELLABLE_STATUSES.includes(status);
}
