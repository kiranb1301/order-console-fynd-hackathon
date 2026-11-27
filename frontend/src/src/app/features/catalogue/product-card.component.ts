import { CurrencyPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';

import { LOW_STOCK_THRESHOLD, Product } from '../../models/product';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyPipe],
  template: `
    <article class="card" [class.sold-out]="soldOut">
      <header>
        <h3>{{ product.name }}</h3>
        <span class="sku mono">{{ product.sku }}</span>
      </header>
      <p class="desc">{{ product.description }}</p>

      <div class="meta">
        <span class="price">{{ product.price | currency: 'USD' }}</span>
        @if (soldOut) {
          <span class="stock out">Out of stock</span>
        } @else if (product.stock_level <= lowThreshold) {
          <span class="stock low">Only {{ product.stock_level }} left</span>
        } @else {
          <span class="stock ok">{{ product.stock_level }} in stock</span>
        }
      </div>

      @if (inCart > 0) {
        <p class="in-cart">{{ inCart }} in current order</p>
      }

      <form class="actions" (submit)="$event.preventDefault(); submit()">
        <label class="visually-hidden" [for]="'qty-' + product.id">Quantity of {{ product.name }}</label>
        <input
          #q
          class="field"
          type="number"
          inputmode="numeric"
          min="1"
          step="1"
          [id]="'qty-' + product.id"
          [max]="available"
          [value]="qty()"
          [disabled]="available < 1"
          (input)="qty.set(q.valueAsNumber)"
        />
        <button type="submit" class="btn btn-primary" [disabled]="!canAdd">
          {{ soldOut ? 'Unavailable' : available < 1 ? 'All added' : 'Add to order' }}
        </button>
      </form>
    </article>
  `,
  styles: [
    `
      .card {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow);
        padding: 1.1rem;
      }
      .card.sold-out { background: #fafafa; }
      .card.sold-out h3, .card.sold-out .price, .card.sold-out .desc { opacity: 0.55; }
      header { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; }
      h3 { margin: 0; font-size: 1.05rem; }
      .sku { font-size: 0.72rem; color: var(--text-muted); background: #f3f4f6; padding: 0.1rem 0.45rem; border-radius: 4px; white-space: nowrap; }
      .desc { margin: 0.5rem 0 1rem; color: var(--text-muted); font-size: 0.9rem; flex: 1; }
      .meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; }
      .price { font-weight: 700; font-size: 1.1rem; color: var(--ink); }
      .stock { font-size: 0.78rem; font-weight: 600; padding: 0.15rem 0.55rem; border-radius: 999px; }
      .stock.ok { background: var(--green-bg); color: var(--green-fg); }
      .stock.low { background: var(--amber-bg); color: var(--amber-fg); }
      .stock.out { background: var(--red-bg); color: var(--red-fg); }
      .in-cart { margin: 0 0 0.6rem; font-size: 0.82rem; color: var(--accent); font-weight: 600; }
      .actions { display: flex; gap: 0.5rem; }
      .actions input { width: 4.5rem; }
      .actions .btn { flex: 1; }
      .visually-hidden {
        position: absolute; width: 1px; height: 1px; overflow: hidden;
        clip: rect(0 0 0 0); white-space: nowrap;
      }
    `,
  ],
})
export class ProductCardComponent {
  @Input({ required: true }) product!: Product;
  /** Units of this product already in the current order. */
  @Input() inCart = 0;
  @Output() addToOrder = new EventEmitter<number>();

  protected readonly lowThreshold = LOW_STOCK_THRESHOLD;
  protected readonly qty = signal(1);

  protected get soldOut(): boolean {
    return !this.product.is_active || this.product.stock_level <= 0;
  }

  protected get available(): number {
    return Math.max(0, this.product.stock_level - this.inCart);
  }

  protected get canAdd(): boolean {
    const q = this.qty();
    return !this.soldOut && this.available > 0 && Number.isInteger(q) && q >= 1 && q <= this.available;
  }

  protected submit(): void {
    if (!this.canAdd) return;
    this.addToOrder.emit(this.qty());
    this.qty.set(1);
  }
}
