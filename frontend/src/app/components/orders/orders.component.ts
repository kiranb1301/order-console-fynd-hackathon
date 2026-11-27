import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { OrderListItem, ORDER_STATUS_LABELS } from '../../models/order';
import { Subject, debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs';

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

  private searchTerms = new Subject<string>();
  private destroy$ = new Subject<void>();

  constructor(private apiService: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.loadOrders();

    // P1 Bug 10: debounce rapid searches and cancel stale requests with switchMap.
    this.searchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(term => {
        this.searchTerm = term;
        return this.apiService.getOrders(this.searchTerm || undefined, this.statusFilter || undefined);
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.orders = res.orders;
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.loading = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadOrders(): void {
    this.loading = true;
    this.apiService.getOrders(this.searchTerm || undefined, this.statusFilter || undefined).subscribe({
      next: (res) => {
        this.orders = res.orders;
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.loading = false;
      },
    });
  }

  onSearch(): void {
    this.searchTerms.next(this.searchTerm);
  }

  onStatusChange(): void {
    this.loadOrders();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.statusFilter = '';
    this.loadOrders();
  }

  viewOrder(orderId: number): void {
    this.router.navigate(['/orders', orderId]);
  }

  cancelOrder(orderId: number): void {
    if (!confirm('Are you sure you want to cancel this order?')) return;
    this.apiService.cancelOrder(orderId).subscribe({
      next: () => {
        this.successMessage = 'Order cancelled successfully. Stock restored.';
        this.loadOrders();
      },
      error: (err) => {
        this.errorMessage = err.message;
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
