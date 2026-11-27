import { Injectable, computed, signal } from '@angular/core';
import { Product } from '../models/product';

export interface CartLine {
  product: Product;
  quantity: number;
}

const toCents = (amount: number): number => Math.round(amount * 100);

/**
 * The order being built. Lives in a service (not a component) so it survives
 * navigating to Orders and back. The server re-validates everything on submit;
 * the checks here only give staff early feedback.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _lines = signal<CartLine[]>([]);

  readonly lines = this._lines.asReadonly();
  readonly count = computed(() => this._lines().length);
  readonly isEmpty = computed(() => this._lines().length === 0);
  /** Summed in integer cents to avoid floating-point drift. */
  readonly total = computed(
    () => this._lines().reduce((sum, l) => sum + toCents(l.product.price) * l.quantity, 0) / 100,
  );

  quantityOf(productId: number): number {
    return this._lines().find((l) => l.product.id === productId)?.quantity ?? 0;
  }

  lineTotal(line: CartLine): number {
    return (toCents(line.product.price) * line.quantity) / 100;
  }

  /** Returns an error message, or null when the line was added. */
  add(product: Product, quantity: number): string | null {
    if (!Number.isInteger(quantity) || quantity < 1) {
      return 'Enter a whole quantity of at least 1.';
    }
    if (!product.is_active || product.stock_level <= 0) {
      return `${product.name} is out of stock.`;
    }
    const inCart = this.quantityOf(product.id);
    const room = product.stock_level - inCart;
    if (quantity > room) {
      return room > 0
        ? `Only ${room} more ${product.name} available (${inCart} already in the order).`
        : `All ${product.stock_level} units of ${product.name} are already in the order.`;
    }
    this._lines.update((lines) =>
      lines.some((l) => l.product.id === product.id)
        ? lines.map((l) => (l.product.id === product.id ? { product, quantity: l.quantity + quantity } : l))
        : [...lines, { product, quantity }],
    );
    return null;
  }

  setQuantity(productId: number, quantity: number): void {
    if (quantity < 1) {
      this.remove(productId);
      return;
    }
    this._lines.update((lines) =>
      lines.map((l) =>
        l.product.id === productId
          ? { ...l, quantity: Math.min(Math.floor(quantity), l.product.stock_level) }
          : l,
      ),
    );
  }

  remove(productId: number): void {
    this._lines.update((lines) => lines.filter((l) => l.product.id !== productId));
  }

  clear(): void {
    this._lines.set([]);
  }

  toRequestItems(): Array<{ product_id: number; quantity: number }> {
    return this._lines().map((l) => ({ product_id: l.product.id, quantity: l.quantity }));
  }

  /**
   * Refresh product snapshots from a fresh catalogue load: drop lines whose
   * product is gone or sold out, clamp quantities to current stock.
   * Returns human-readable notes about anything that changed.
   */
  syncWithCatalogue(products: Product[]): string[] {
    const byId = new Map(products.map((p) => [p.id, p]));
    const notes: string[] = [];
    const next: CartLine[] = [];

    for (const line of this._lines()) {
      const fresh = byId.get(line.product.id);
      if (!fresh || !fresh.is_active || fresh.stock_level <= 0) {
        notes.push(`${line.product.name} is no longer available and was removed from the order.`);
        continue;
      }
      if (line.quantity > fresh.stock_level) {
        notes.push(`${fresh.name} quantity reduced to ${fresh.stock_level} (current stock).`);
        next.push({ product: fresh, quantity: fresh.stock_level });
      } else {
        next.push({ product: fresh, quantity: line.quantity });
      }
    }
    this._lines.set(next);
    return notes;
  }
}
