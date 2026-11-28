import { ChangeDetectorRef, Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { OrderListItem, ORDER_STATUS_LABELS } from '../../models/order';
import { Subject, of, debounceTime, distinctUntilChanged, switchMap, takeUntil, catchError } from 'rxjs';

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

  private searchTerms = new Subject<{ search: string; status: string }>();
  private destroy$ = new Subject<void>();

  constructor(private apiService: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.loadOrders();

    // Single pipeline for search + status changes: debounced, deduplicated, and
    // switchMap cancels stale requests so an older response can never overwrite
    // a newer one. Errors are caught per-request (of(null)) so the pipeline
    // itself stays alive after a failed request.
    this.searchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged((a, b) => a.search === b.search && a.status === b.status),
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
      this.errorMessage = null;
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadOrders(): void {
    this.loading = true;
    this.errorMessage = null;
    this.apiService.getOrders(this.searchTerm || undefined, this.statusFilter || undefined).subscribe({
      next: (res) => {
        this.orders = res.orders;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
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