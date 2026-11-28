import { ChangeDetectorRef, Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { OrderListItem, ORDER_STATUS_LABELS } from '../../models/order';
import { Subject, of, debounceTime, distinctUntilChanged, switchMap, takeUntil, catchError, tap } from 'rxjs';

interface Filters {
  search: string;
  status: string;
}

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.scss']
})
export class OrdersComponent implements OnInit, OnDestroy {
  orders: OrderListItem[] = [];
  searchTerm = '';
  statusFilter = '';
  loading = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;
  readonly statusLabels = ORDER_STATUS_LABELS;
  private readonly cdr = inject(ChangeDetectorRef);

  /** Raw input from the search box / status filter (debounced before loading). */
  private searchTerms = new Subject<Filters>();
  /** Every load (initial, retry, cancel-refresh, filters) goes through this one stream. */
  private load$ = new Subject<Filters>();
  private destroy$ = new Subject<void>();

  constructor(private apiService: ApiService, private router: Router) {
    // Typing / filter changes: wait for a pause, skip repeats, then request a load.
    this.searchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged((a, b) => a.search === b.search && a.status === b.status),
      takeUntil(this.destroy$)
    ).subscribe((filters) => this.load$.next(filters));

    // The single loading pipeline. switchMap cancels a stale in-flight request so an
    // older response can never overwrite a newer one; errors are caught per-request
    // (of(null)) so the pipeline itself stays alive after a failure.
    this.load$.pipe(
      tap(() => {
        this.loading = true;
        this.errorMessage = null;
        this.cdr.markForCheck();
      }),
      switchMap(({ search, status }) =>
        this.apiService.getOrders(search || undefined, status || undefined).pipe(
          catchError((err) => {
            this.errorMessage = err.message;
            this.loading = false;
            this.cdr.markForCheck();
            return of(null);
          })
        )
      ),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res === null) return; // error already surfaced; keep the pipeline alive
      this.orders = res.orders;
      this.loading = false;
      this.cdr.markForCheck();
    });
  }

  ngOnInit(): void {
    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Load with the current filters (initial load, retry, and refresh after cancel). */
  loadOrders(): void {
    this.load$.next({ search: this.searchTerm, status: this.statusFilter });
  }

  retryLoad(): void {
    this.loadOrders();
  }

  get showEmptyState(): boolean {
    return !this.loading && !this.errorMessage && this.orders.length === 0;
  }

  onSearch(): void {
    this.searchTerms.next({ search: this.searchTerm, status: this.statusFilter });
  }

  onStatusChange(): void {
    this.searchTerms.next({ search: this.searchTerm, status: this.statusFilter });
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.statusFilter = '';
    this.searchTerms.next({ search: '', status: '' });
  }

  viewOrder(orderId: number): void {
    this.router.navigate(['/orders', orderId]);
  }

  cancelOrder(orderId: number): void {
    if (!confirm('Are you sure you want to cancel this order?')) return;
    this.apiService.cancelOrder(orderId).subscribe({
      next: () => {
        this.successMessage = 'Order cancelled successfully. Stock restored.';
        this.cdr.markForCheck();
        this.loadOrders();
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.cdr.markForCheck();
      },
    });
  }

  canCancel(status: string): boolean {
    return status === 'PLACED' || status === 'PACKED';
  }

  createOrder(): void {
    this.router.navigate(['/catalogue']);
  }
}