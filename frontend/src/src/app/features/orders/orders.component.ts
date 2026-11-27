import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { OrderListItem, STATUS_LABELS, STATUS_OPTIONS } from '../../models/order';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

interface Query {
  search: string;
  status: string;
  /** Bumped to force a reload with unchanged filters. */
  nonce: number;
}

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, StatusBadgeComponent],
  template: `
    <div class="page-header header-row">
      <div>
        <h1>Orders</h1>
        <p>Search by reference, filter by status, open an order to manage fulfilment.</p>
      </div>
      <a routerLink="/catalogue" class="btn btn-success">+ New order</a>
    </div>

    <form class="filters" role="search" (submit)="$event.preventDefault()">
      <label class="visually-hidden" for="order-search">Search by order reference</label>
      <input
        #search
        id="order-search"
        class="field grow"
        type="search"
        placeholder="Search by order reference…"
        autocomplete="off"
        [value]="query().search"
        (input)="setSearch(search.value)"
      />
      <label class="visually-hidden" for="order-status">Filter by status</label>
      <select #status id="order-status" class="field" [value]="query().status" (change)="setStatus(status.value)">
        <option value="">All statuses</option>
        @for (s of statusOptions; track s) {
          <option [value]="s">{{ labels[s] }}</option>
        }
      </select>
      @if (hasFilters()) {
        <button type="button" class="btn" (click)="clearFilters()">Clear filters</button>
      }
    </form>

    @if (error(); as message) {
      <div class="state-box error" role="alert">
        <p>{{ message }}</p>
        <button type="button" class="btn" (click)="reload()">Retry</button>
      </div>
    } @else if (loading() && orders().length === 0) {
      <div class="state-box">Loading orders…</div>
    } @else if (orders().length === 0) {
      <div class="state-box">
        @if (hasFilters()) {
          No orders match your filters.
        } @else {
          No orders yet. <a routerLink="/catalogue">Create the first one.</a>
        }
      </div>
    } @else {
      <p class="count muted" aria-live="polite">{{ orders().length }} {{ orders().length === 1 ? 'order' : 'orders' }}</p>
      <div class="table-wrap" [class.refreshing]="loading()">
        <table class="data">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Status</th>
              <th class="num">Items</th>
              <th class="num">Total</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            @for (order of orders(); track order.id) {
              <tr class="row" (click)="open(order.id)">
                <td><a class="ref mono" [routerLink]="['/orders', order.id]" (click)="$event.stopPropagation()">{{ order.reference }}</a></td>
                <td><app-status-badge [status]="order.status" /></td>
                <td class="num">{{ order.item_count }}</td>
                <td class="num">{{ order.total_amount | currency: 'USD' }}</td>
                <td class="muted">{{ order.created_at | date: 'medium' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [
    `
      .header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
      .filters { display: flex; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 1rem; }
      .grow { flex: 1; min-width: 14rem; }
      .count { margin: 0 0 0.5rem; font-size: 0.85rem; }
      .row { cursor: pointer; transition: background 0.12s; }
      .row:hover { background: #f9fafb; }
      .ref { font-weight: 600; text-decoration: none; }
      .ref:hover { text-decoration: underline; }
      .refreshing { opacity: 0.6; transition: opacity 0.15s; }
      .visually-hidden {
        position: absolute; width: 1px; height: 1px; overflow: hidden;
        clip: rect(0 0 0 0); white-space: nowrap;
      }
    `,
  ],
})
export class OrdersComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly labels = STATUS_LABELS;

  protected readonly query = signal<Query>({ search: '', status: '', nonce: 0 });
  protected readonly orders = signal<OrderListItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly hasFilters = computed(() => !!this.query().search.trim() || !!this.query().status);

  constructor() {
    // Debounce typing, and let switchMap cancel in-flight requests so a slow
    // earlier response can never overwrite a newer one.
    toObservable(this.query)
      .pipe(
        debounceTime(250),
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap((q) =>
          this.api.getOrders(q.search, q.status).pipe(
            catchError((err: Error) => {
              this.error.set(err.message);
              return of<OrderListItem[] | null>(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result) this.orders.set(result);
        this.loading.set(false);
      });
  }

  protected setSearch(value: string): void {
    this.query.update((q) => ({ ...q, search: value }));
  }

  protected setStatus(value: string): void {
    this.query.update((q) => ({ ...q, status: value }));
  }

  protected clearFilters(): void {
    this.query.update((q) => ({ search: '', status: '', nonce: q.nonce + 1 }));
  }

  protected reload(): void {
    this.query.update((q) => ({ ...q, nonce: q.nonce + 1 }));
  }

  protected open(id: number): void {
    this.router.navigate(['/orders', id]);
  }
}
