import { CurrencyPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';

import { CartService } from '../../core/cart.service';

@Component({
  selector: 'app-cart-panel',
  standalone: true,
  imports: [CurrencyPipe],
  template: `
    <aside class="cart panel" aria-label="Current order">
      <div class="head">
        <h2>Current order</h2>
        @if (!cart.isEmpty()) {
          <button type="button" class="btn btn-ghost" (click)="cart.clear()" [disabled]="submitting">Clear</button>
        }
      </div>

      @if (cart.isEmpty()) {
        <p class="empty">No items yet. Add products from the catalogue.</p>
      } @else {
        <ul>
          @for (line of cart.lines(); track line.product.id) {
            <li>
              <div class="info">
                <strong>{{ line.product.name }}</strong>
                <span class="muted">{{ line.product.price | currency: 'USD' }} each</span>
              </div>
              <div class="stepper" role="group" [attr.aria-label]="'Quantity of ' + line.product.name">
                <button type="button" aria-label="Decrease quantity" [disabled]="submitting"
                        (click)="cart.setQuantity(line.product.id, line.quantity - 1)">−</button>
                <span aria-live="polite">{{ line.quantity }}</span>
                <button type="button" aria-label="Increase quantity"
                        [disabled]="submitting || line.quantity >= line.product.stock_level"
                        (click)="cart.setQuantity(line.product.id, line.quantity + 1)">+</button>
              </div>
              <span class="line-total">{{ cart.lineTotal(line) | currency: 'USD' }}</span>
              <button type="button" class="remove" [attr.aria-label]="'Remove ' + line.product.name"
                      [disabled]="submitting" (click)="cart.remove(line.product.id)">✕</button>
            </li>
          }
        </ul>

        <div class="total">
          <span>Total</span>
          <strong>{{ cart.total() | currency: 'USD' }}</strong>
        </div>

        <button type="button" class="btn btn-success btn-block" [disabled]="submitting" (click)="place.emit()">
          {{ submitting ? 'Placing order…' : 'Place order' }}
        </button>
      }
    </aside>
  `,
  styles: [
    `
      .cart { position: sticky; top: 5rem; }
      .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; }
      h2 { margin: 0; font-size: 1.1rem; }
      .empty { color: var(--text-muted); margin: 0.5rem 0 0; font-size: 0.92rem; }
      ul { list-style: none; margin: 0; padding: 0; }
      li {
        display: grid;
        grid-template-columns: 1fr auto auto auto;
        gap: 0.6rem;
        align-items: center;
        padding: 0.7rem 0;
        border-bottom: 1px solid var(--border);
      }
      .info { display: flex; flex-direction: column; min-width: 0; font-size: 0.92rem; }
      .info .muted { font-size: 0.78rem; }
      .stepper { display: inline-flex; align-items: center; border: 1px solid var(--border-strong); border-radius: var(--radius); }
      .stepper button { border: none; background: none; width: 1.8rem; height: 1.8rem; cursor: pointer; font-size: 1rem; }
      .stepper button:disabled { opacity: 0.35; cursor: not-allowed; }
      .stepper span { min-width: 1.6rem; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
      .line-total { font-weight: 600; min-width: 4.2rem; text-align: right; font-variant-numeric: tabular-nums; }
      .remove { background: none; border: none; color: #b91c1c; cursor: pointer; font-size: 0.95rem; }
      .total { display: flex; justify-content: space-between; align-items: baseline; padding: 1rem 0; font-size: 1.15rem; }
      .total span { color: var(--text-muted); }
    `,
  ],
})
export class CartPanelComponent {
  protected readonly cart = inject(CartService);
  @Input() submitting = false;
  @Output() place = new EventEmitter<void>();
}
