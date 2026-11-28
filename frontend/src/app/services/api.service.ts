import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { Product } from '../models/product';
import { Order, OrderListItem, CreateOrderRequest, TransitionOrderRequest } from '../models/order';
import { environment } from '../../environments/environment';

// No authentication is required for the order console (store-ops tool).
const API_BASE = environment.apiBase;
const REQUEST_TIMEOUT_MS = 15000;

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  constructor(private http: HttpClient) {}

  private handleError(error: HttpErrorResponse): Observable<never> {
    let message = 'An unknown error occurred';
    // timeout() rejects with a TimeoutError (not an HttpErrorResponse).
    if ((error as unknown as { name?: string }).name === 'TimeoutError') {
      message = `The request timed out after ${REQUEST_TIMEOUT_MS / 1000}s. The backend may be unavailable.`;
    } else if (error.status === 0) {
      message = 'Cannot reach the API server. Check that the Django backend is running and CORS is configured.';
    } else if (error.error instanceof ErrorEvent) {
      message = error.error.message;
    } else if (error.error && typeof error.error === 'object' && error.error.error) {
      message = Array.isArray(error.error.error) ? error.error.error.join(', ') : error.error.error;
    } else {
      message = `Server returned code ${error.status}`;
    }
    return throwError(() => new Error(message));
  }

  private getHeaders(): { [key: string]: string } {
    return {};
  }

  // Products
  getProducts(): Observable<{ products: Product[] }> {
    return this.http.get<{ products: Product[] }>(`${API_BASE}/products/`, { headers: this.getHeaders() }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      catchError(this.handleError)
    );
  }

  getProduct(id: number): Observable<Product> {
    return this.http.get<Product>(`${API_BASE}/products/${id}/`, { headers: this.getHeaders() }).pipe(
      catchError(this.handleError)
    );
  }

  // Orders
  getOrders(search?: string, status?: string): Observable<{ orders: OrderListItem[] }> {
    let url = `${API_BASE}/orders/`;
    const params: string[] = [];
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (status) params.push(`status=${encodeURIComponent(status)}`);
    if (params.length) url += `?${params.join('&')}`;
    return this.http.get<{ orders: OrderListItem[] }>(url, { headers: this.getHeaders() }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      catchError(this.handleError)
    );
  }

  getOrder(id: number): Observable<Order> {
    return this.http.get<Order>(`${API_BASE}/orders/${id}/`, { headers: this.getHeaders() }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      catchError(this.handleError)
    );
  }

  createOrder(request: CreateOrderRequest): Observable<Order> {
    return this.http.post<Order>(`${API_BASE}/orders/create/`, request, { headers: this.getHeaders() }).pipe(
      catchError(this.handleError)
    );
  }

  cancelOrder(id: number): Observable<Order> {
    return this.http.post<Order>(`${API_BASE}/orders/${id}/cancel/`, {}, { headers: this.getHeaders() }).pipe(
      catchError(this.handleError)
    );
  }

  transitionOrder(id: number, request: TransitionOrderRequest): Observable<Order> {
    return this.http.post<Order>(`${API_BASE}/orders/${id}/transition/`, request, { headers: this.getHeaders() }).pipe(
      catchError(this.handleError)
    );
  }
}
