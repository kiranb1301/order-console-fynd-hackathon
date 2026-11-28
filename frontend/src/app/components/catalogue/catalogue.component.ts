import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { Product } from '../../models/product';

@Component({
  selector: 'app-catalogue',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './catalogue.component.html',
  styleUrls: ['./catalogue.component.scss']
})
export class CatalogueComponent implements OnInit {
  products: Product[] = [];
  orderItems: { product: Product; quantity: number }[] = [];
  quantities: { [key: number]: number } = {};
  loading = false;
  loadError: string | null = null;
  errorMessage: string | null = null;
  successMessage: string | null = null;
  private readonly cdr = inject(ChangeDetectorRef);

  constructor(private apiService: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.loading = true;
    this.loadError = null;
    this.apiService.getProducts().pipe(
      finalize(() => { this.loading = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (res) => { this.products = res.products; this.cdr.markForCheck(); },
      error: (err) => { this.loadError = err.message; this.cdr.markForCheck(); },
    });
  }

  retryLoadProducts(): void {
    this.loadProducts();
  }

  get showEmptyState(): boolean {
    return !this.loading && !this.loadError && this.products.length === 0;
  }

  addToOrder(product: Product): void {
    const qty = this.quantities[product.id] || 0;
    if (qty <= 0) return;
    const alreadyInOrder = this.orderItems.find(item => item.product.id === product.id)?.quantity || 0;
    const totalRequested = alreadyInOrder + qty;
    if (totalRequested > product.stock_level) {
      const remaining = product.stock_level - alreadyInOrder;
      this.errorMessage = remaining > 0
        ? `Cannot add ${qty} × ${product.name}. You already have ${alreadyInOrder} in the order; only ${remaining} more available.`
        : `Cannot add ${product.name}. It is out of stock.`;
      setTimeout(() => { this.errorMessage = null; this.cdr.markForCheck(); }, 4000);
      return;
    }
    const existing = this.orderItems.find(item => item.product.id === product.id);
    if (existing) {
      existing.quantity += qty;
    } else {
      this.orderItems.push({ product, quantity: qty });
    }
    this.quantities[product.id] = 0;
    this.errorMessage = null;
    this.successMessage = `Added ${qty} × ${product.name} to order`;
    setTimeout(() => { this.successMessage = null; this.cdr.markForCheck(); }, 3000);
  }

  removeFromOrder(productId: number): void {
    this.orderItems = this.orderItems.filter(item => item.product.id !== productId);
  }

  clearOrder(): void {
    this.orderItems = [];
    this.errorMessage = null;
    // Keep the success message visible so the user sees placement feedback.
  }

  getOrderTotal(): number {
    return this.orderItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  }

  remainingStock(product: Product): number {
    const alreadyInOrder = this.orderItems.find(item => item.product.id === product.id)?.quantity || 0;
    return product.stock_level - alreadyInOrder;
  }

  canAdd(product: Product): boolean {
    const qty = this.quantities[product.id] || 0;
    return product.stock_level > 0 && qty > 0 && this.remainingStock(product) >= qty;
  }

  submitOrder(): void {
    if (this.orderItems.length === 0) return;
    const items = this.orderItems.map(item => ({
      product_id: item.product.id,
      quantity: item.quantity,
    }));
    this.apiService.createOrder({ items }).subscribe({
      next: (order) => {
        this.successMessage = `Order ${order.reference} placed successfully!`;
        this.errorMessage = null;
        this.clearOrder();
        this.cdr.markForCheck();
        setTimeout(() => this.router.navigate(['/orders']), 1500);
      },
      error: (err) => { this.errorMessage = err.message; this.cdr.markForCheck(); },
    });
  }
}