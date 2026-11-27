import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { ApiService } from '../../core/api.service';
import { CartService } from '../../core/cart.service';
import { ToastService } from '../../core/toast.service';
import { Product } from '../../models/product';
import { CartPanelComponent } from './cart-panel.component';
import { ProductCardComponent } from './product-card.component';

@Component({
  selector: 'app-catalogue',
  standalone: true,
  imports: [ProductCardComponent, CartPanelComponent],
  template: `
    <div class="page-header">
      <h1>New order</h1>
      <p>Pick products and quantities, review the total, then place the order.</p>
    </div>

    <div class="layout">
      <section aria-label="Product catalogue">
        @if (loadError(); as message) {
          <div class="state-box error" role="alert">
            <p>{{ message }}</p>
            <button type="button" class="btn" (click)="loadProducts()">Retry</button>
          </div>
        } @else if (loading() && products().length === 0) {
          <div class="state-box">Loading catalogue…</div>
        } @else if (products().length === 0) {
          <div class="state-box">The catalogue is empty.</div>
        } @else {
          <div class="grid">
            @for (product of products(); track product.id) {
              <app-product-card
                [product]="product"
                [inCart]="cart.quantityOf(product.id)"
                (addToOrder)="onAdd(product, $event)"
              />
            }
          </div>
        }
      </section>

      <app-cart-panel [submitting]="submitting()" (place)="placeOrder()" />
    </div>
  `,
  styles: [
    `
      .layout { display: grid; grid-template-columns: minmax(0, 1fr) 22rem; gap: 1.5rem; align-items: start; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1rem; }
      @media (max-width: 900px) {
        .layout { grid-template-columns: 1fr; }
      }
    `,
  ],
})
export class CatalogueComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly cart = inject(CartService);

  protected readonly products = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly submitting = signal(false);

  ngOnInit(): void {
    this.loadProducts();
  }

  protected loadProducts(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.getProducts().subscribe({
      next: (products) => {
        this.products.set(products);
        this.loading.set(false);
        // Reconcile the cart with real stock so staff never submit a stale order.
        this.cart.syncWithCatalogue(products).forEach((note) => this.toast.info(note));
      },
      error: (err: Error) => {
        this.loadError.set(err.message);
        this.loading.set(false);
      },
    });
  }

  protected onAdd(product: Product, quantity: number): void {
    const problem = this.cart.add(product, quantity);
    if (problem) this.toast.error(problem);
  }

  protected placeOrder(): void {
    if (this.submitting() || this.cart.isEmpty()) return;
    this.submitting.set(true);

    this.api.createOrder({ items: this.cart.toRequestItems() }).subscribe({
      next: (order) => {
        this.cart.clear();
        this.submitting.set(false);
        this.toast.success(`Order ${order.reference} placed.`);
        this.router.navigate(order.id ? ['/orders', order.id] : ['/orders']);
      },
      error: (err: Error) => {
        this.submitting.set(false);
        // The whole order is rejected server-side; nothing was deducted.
        this.toast.error(`Order not placed. ${err.message}`);
        this.loadProducts(); // show true stock levels and fix up the cart
      },
    });
  }
}
