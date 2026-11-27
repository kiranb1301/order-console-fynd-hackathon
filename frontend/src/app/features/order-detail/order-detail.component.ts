import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { ConfirmService } from '../../core/confirm.service';
import { ToastService } from '../../core/toast.service';
import {
  FULFILMENT_STEPS,
  NEXT_STATUS,
  Order,
  STATUS_LABELS,
  OrderStatus,
  canCancel,
} from '../../models/order';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

type StepState = 'done' | 'current' | 'todo';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, StatusBadgeComponent],
  template: `
    <a routerLink="/orders" class="back">← All orders</a>

    @if (error(); as message) {
      <div class="state-box error" role="alert">
        <p>{{ message }}</p>
        <button type="button" class="btn" (click)="load(orderId())">Retry</button>
      </div>
    } @else if (order(); as o) {
      <div class="page-header title-row">
        <div>
          <h1 class="mono">{{ o.reference }}</h1>
          <p class="meta">
            <app-status-badge [status]="o.status" />
            <span>Created {{ o.created_at | date: 'medium' }}</span>
            <span>Updated {{ o.updated_at | date: 'medium' }}</span>
          </p>
        </div>
      </div>

      <div class="layout">
        <section class="panel" aria-label="Items">
          <h2>Items</h2>
          <div class="table-wrap flat">
            <table class="data">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th class="num">Qty</th>
                  <th class="num">Price</th>
                  <th class="num">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                @for (item of o.items; track item.id) {
                  <tr>
                    <td>{{ item.product_name }}</td>
                    <td class="mono muted">{{ item.product_sku }}</td>
                    <td class="num">{{ item.quantity }}</td>
                    <td class="num">{{ item.price | currency: 'USD' }}</td>
                    <td class="num">{{ item.subtotal | currency: 'USD' }}</td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="4" class="num total-label">Total</td>
                  <td class="num total">{{ o.total_amount | currency: 'USD' }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section class="panel" aria-label="Fulfilment">
          <h2>Fulfilment</h2>

          @if (o.status === 'CANCELLED') {
            <p class="banner cancelled">This order was cancelled and its stock has been returned to inventory.</p>
          } @else {
            <ol class="steps" aria-label="Progress">
              @for (step of steps(); track step.status) {
                <li [class]="step.state">
                  <span class="dot" aria-hidden="true">{{ step.state === 'done' ? '✓' : '' }}</span>
                  <span>{{ step.label }}</span>
                  @if (step.state === 'current') { <span class="visually-hidden">(current)</span> }
                </li>
              }
            </ol>
          }

          <div class="actions">
            @if (nextStatus(); as next) {
              <button type="button" class="btn btn-primary btn-block" [disabled]="busy()" (click)="advance(next)">
                {{ busy() ? 'Updating…' : 'Mark as ' + labels[next].toLowerCase() }}
              </button>
            }
            @if (cancellable()) {
              <button type="button" class="btn btn-outline-danger btn-block" [disabled]="busy()" (click)="cancel()">
                Cancel order
              </button>
              <p class="hint">Cancelling returns all items to stock.</p>
            }
            @if (o.status === 'SHIPPED') {
              <p class="hint">Shipped orders can no longer be changed or cancelled.</p>
            }
          </div>
        </section>
      </div>
    } @else {
      <div class="state-box">Loading order…</div>
    }
  `,
  styles: [
    `
      .back { display: inline-block; margin-bottom: 1rem; text-decoration: none; font-weight: 500; }
      .back:hover { text-decoration: underline; }
      .title-row h1 { margin: 0 0 0.5rem; font-size: 1.6rem; }
      .meta { display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; font-size: 0.88rem; }
      .layout { display: grid; grid-template-columns: minmax(0, 1fr) 20rem; gap: 1.5rem; align-items: start; }
      h2 { margin: 0 0 1rem; font-size: 1.05rem; }
      .table-wrap.flat { box-shadow: none; }
      tfoot td { border-top: 2px solid var(--ink); border-bottom: none; font-weight: 700; }
      .total-label { color: var(--text-muted); }
      .total { color: var(--ink); font-size: 1.1rem; }

      .steps { list-style: none; margin: 0 0 1.25rem; padding: 0; display: flex; flex-direction: column; gap: 0.75rem; }
      .steps li { display: flex; align-items: center; gap: 0.75rem; color: var(--text-muted); font-weight: 500; }
      .dot {
        width: 1.5rem; height: 1.5rem; border-radius: 50%;
        border: 2px solid var(--border-strong);
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.8rem; font-weight: 700; color: #fff;
      }
      .steps li.done { color: var(--text); }
      .steps li.done .dot { background: #059669; border-color: #059669; }
      .steps li.current { color: var(--ink); font-weight: 700; }
      .steps li.current .dot { border-color: var(--accent); box-shadow: 0 0 0 3px var(--blue-bg); }

      .banner { padding: 0.8rem 1rem; border-radius: var(--radius); margin: 0 0 1.25rem; font-size: 0.92rem; }
      .banner.cancelled { background: var(--red-bg); color: var(--red-fg); border: 1px solid var(--red-bd); }

      .actions { display: flex; flex-direction: column; gap: 0.6rem; }
      .hint { margin: 0; font-size: 0.82rem; color: var(--text-muted); }
      .visually-hidden {
        position: absolute; width: 1px; height: 1px; overflow: hidden;
        clip: rect(0 0 0 0); white-space: nowrap;
      }
      @media (max-width: 860px) { .layout { grid-template-columns: 1fr; } }
    `,
  ],
})
export class OrderDetailComponent {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly labels = STATUS_LABELS;
  protected readonly orderId = signal(NaN);
  protected readonly order = signal<Order | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly nextStatus = computed(() => {
    const o = this.order();
    return o ? NEXT_STATUS[o.status] : null;
  });
  protected readonly cancellable = computed(() => {
    const o = this.order();
    return !!o && canCancel(o.status);
  });
  protected readonly steps = computed(() => {
    const current = FULFILMENT_STEPS.indexOf(this.order()?.status as OrderStatus);
    return FULFILMENT_STEPS.map((status, i) => ({
      status,
      label: STATUS_LABELS[status],
      state: (i < current ? 'done' : i === current ? 'current' : 'todo') as StepState,
    }));
  });

  constructor() {
    // Reacts to the :id param changing, not just the first load.
    inject(ActivatedRoute)
      .paramMap.pipe(
        map((p) => Number(p.get('id'))),
        takeUntilDestroyed(),
      )
      .subscribe((id) => this.load(id));
  }

  protected load(id: number): void {
    this.orderId.set(id);
    this.order.set(null);
    this.error.set(null);
    if (!Number.isInteger(id) || id < 1) {
      this.error.set('That is not a valid order id.');
      return;
    }
    this.api.getOrder(id).subscribe({
      next: (order) => {
        this.order.set(order);
      },
      error: (err: Error) => this.error.set(err.message),
    });
  }

  protected advance(next: OrderStatus): void {
    const o = this.order();
    if (!o || this.busy()) return;
    this.busy.set(true);
    this.api.transitionOrder(o.id, { status: next }).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.busy.set(false);
        this.toast.success(`${updated.reference} is now ${STATUS_LABELS[updated.status].toLowerCase()}.`);
      },
      error: (err: Error) => this.failAndResync(o.id, err),
    });
  }

  protected async cancel(): Promise<void> {
    const o = this.order();
    if (!o || this.busy()) return;
    const ok = await this.confirm.ask({
      title: `Cancel order ${o.reference}?`,
      message: 'All items will be returned to stock. This cannot be undone.',
      confirmLabel: 'Cancel order',
      cancelLabel: 'Keep order',
      danger: true,
    });
    if (!ok) return;

    this.busy.set(true);
    this.api.cancelOrder(o.id).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.busy.set(false);
        this.toast.success(`${updated.reference} cancelled. Stock returned to inventory.`);
      },
      error: (err: Error) => this.failAndResync(o.id, err),
    });
  }

  /** Show the server's reason, then reload so the screen matches stored data. */
  private failAndResync(id: number, err: Error): void {
    this.busy.set(false);
    this.toast.error(err.message);
    this.api.getOrder(id).subscribe({ next: (o) => this.order.set(o) });
  }
}
