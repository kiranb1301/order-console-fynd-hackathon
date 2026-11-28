import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { Order, VALID_TRANSITIONS } from '../../models/order';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './order-detail.component.html',
  styleUrls: ['./order-detail.component.scss']
})
export class OrderDetailComponent implements OnInit {
  order: Order | null = null;
  loading = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;
  newStatus = '';
  currentId: number | null = null;
  private readonly cdr = inject(ChangeDetectorRef);
  readonly validTransitions = VALID_TRANSITIONS;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService
  ) {}

  ngOnInit(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const id = Number(rawId);
    if (!rawId || !Number.isInteger(id) || id < 1) {
      // Never send a request for an invalid id — show an error state instead.
      this.errorMessage = 'Invalid order ID.';
      this.loading = false;
      return;
    }
    this.currentId = id;
    this.loadOrder(id);
  }

  loadOrder(id: number): void {
    this.loading = true;
    this.errorMessage = null;
    this.apiService.getOrder(id).pipe(
      finalize(() => { this.loading = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (order) => {
        this.order = order;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.cdr.markForCheck();
      },
    });
  }

  retryLoad(): void {
    if (this.currentId !== null) {
      this.loadOrder(this.currentId);
    }
  }

  get showErrorState(): boolean {
    return !this.loading && !this.order && this.errorMessage !== null;
  }

  get availableTransitions(): string[] {
    if (!this.order) return [];
    return this.validTransitions[this.order.status] || [];
  }

  transitionOrder(): void {
    if (!this.order || !this.newStatus) return;
    this.apiService.transitionOrder(this.order.id, { status: this.newStatus }).subscribe({
      next: (updated) => {
        this.order = updated;
        this.newStatus = '';
        this.successMessage = 'Status changed to ' + updated.status_display;
        this.errorMessage = null;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.cdr.markForCheck();
      },
    });
  }

  cancelOrder(): void {
    if (!this.order) return;
    if (!confirm('Are you sure you want to cancel this order?')) return;
    this.apiService.cancelOrder(this.order.id).subscribe({
      next: (updated) => {
        this.order = updated;
        this.successMessage = 'Order cancelled. Stock restored.';
        this.errorMessage = null;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.errorMessage = err.message;
        this.cdr.markForCheck();
      },
    });
  }

  goBack(): void {
    this.router.navigate(['/orders']);
  }

  createOrder(): void {
    this.router.navigate(['/catalogue']);
  }

  getStatusColor(status: string): string {
    const colors: Record<string, string> = {
      PLACED: '#1e40af',
      PACKED: '#92400e',
      SHIPPED: '#065f46',
      CANCELLED: '#991b1b',
    };
    return colors[status] || '#6b7280';
  }
}