import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { API_BASE } from './api.config';
import { Product } from '../models/product';
import {
  CreatedOrder,
  CreateOrderRequest,
  Order,
  OrderItem,
  OrderListItem,
  OrderStatus,
  TransitionOrderRequest,
} from '../models/order';

/** Error carrying a message that is safe to show to staff. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

// --- Wire formats -----------------------------------------------------------
// Django REST Framework serialises DecimalFields as strings, so money may
// arrive as "12.50". We normalise to numbers once, here, so the rest of the
// app can rely on the model types.

type Money = number | string;

interface RawProduct extends Omit<Product, 'price'> {
  price: Money;
}
interface RawOrderItem extends Omit<OrderItem, 'price' | 'subtotal'> {
  price: Money;
  subtotal: Money;
}
interface RawOrder extends Omit<Order, 'total_amount' | 'items' | 'status'> {
  status: string;
  total_amount: Money;
  items: RawOrderItem[];
}
interface RawOrderListItem extends Omit<OrderListItem, 'total_amount' | 'status'> {
  status: string;
  total_amount: Money;
}

interface RawCreatedOrder extends Omit<CreatedOrder, 'total_amount' | 'status'> {
  status: string;
  total_amount: Money;
}

const toProduct = (p: RawProduct): Product => ({ ...p, price: Number(p.price) });

const toOrder = (o: RawOrder): Order => ({
  ...o,
  status: o.status as OrderStatus,
  total_amount: Number(o.total_amount),
  items: (o.items ?? []).map((i) => ({ ...i, price: Number(i.price), subtotal: Number(i.subtotal) })),
});

const toOrderListItem = (o: RawOrderListItem): OrderListItem => ({
  ...o,
  status: o.status as OrderStatus,
  total_amount: Number(o.total_amount),
});

// --- Error handling ---------------------------------------------------------

function pickMessage(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(pickMessage).filter(Boolean).join(', ') || null;
  if (value && typeof value === 'object') {
    return (
      Object.values(value as Record<string, unknown>).map(pickMessage).filter(Boolean).join(' ') || null
    );
  }
  return null;
}

/** Django's str(ValidationError) looks like "['message']"; unwrap it. */
function unwrapDjango(message: string): string {
  const m = /^\[(['"])([\s\S]*)\1\]$/.exec(message.trim());
  return m ? m[2] : message;
}

function describeError(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return `Cannot reach the server at ${API_BASE}. Check that the API is running.`;
  }
  const body: unknown = err.error;
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    const message = pickMessage(b['error'] ?? b['detail'] ?? b['message'] ?? b['errors'] ?? body);
    if (message) return unwrapDjango(message);
  } else if (typeof body === 'string' && body.length > 0 && body.length < 200 && !body.trimStart().startsWith('<')) {
    return body;
  }
  return `Request failed (HTTP ${err.status}).`;
}

const fail = (err: HttpErrorResponse): Observable<never> =>
  throwError(() => new ApiError(describeError(err), err.status));

// --- Service ----------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  getProducts(): Observable<Product[]> {
    return this.http.get<{ products: RawProduct[] }>(`${API_BASE}/products/`).pipe(
      map((res) => res.products.map(toProduct)),
      catchError(fail),
    );
  }

  getOrders(search?: string, status?: string): Observable<OrderListItem[]> {
    let params = new HttpParams();
    if (search?.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    return this.http.get<{ orders: RawOrderListItem[] }>(`${API_BASE}/orders/`, { params }).pipe(
      map((res) => res.orders.map(toOrderListItem)),
      catchError(fail),
    );
  }

  getOrder(id: number): Observable<Order> {
    return this.http.get<RawOrder>(`${API_BASE}/orders/${id}/`).pipe(map(toOrder), catchError(fail));
  }

  /** The create endpoint returns only a summary (id, reference, total). */
  createOrder(request: CreateOrderRequest): Observable<CreatedOrder> {
    return this.http.post<RawCreatedOrder>(`${API_BASE}/orders/create/`, request).pipe(
      map((o) => ({ ...o, status: o.status as OrderStatus, total_amount: Number(o.total_amount) })),
      catchError(fail),
    );
  }

  // The transition and cancel endpoints return only a short confirmation
  // ({id, reference, old_status/new_status, message}), not the full order.
  // So after a successful call we re-fetch the order; the screen then always
  // shows exactly what is stored.
  transitionOrder(id: number, request: TransitionOrderRequest): Observable<Order> {
    return this.http.post(`${API_BASE}/orders/${id}/transition/`, request).pipe(
      catchError(fail),
      switchMap(() => this.getOrder(id)),
    );
  }

  cancelOrder(id: number): Observable<Order> {
    return this.http.post(`${API_BASE}/orders/${id}/cancel/`, {}).pipe(
      catchError(fail),
      switchMap(() => this.getOrder(id)),
    );
  }
}
