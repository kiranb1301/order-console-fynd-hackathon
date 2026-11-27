import { Component, Input } from '@angular/core';
import { OrderStatus, STATUS_LABELS } from '../models/order';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `<span class="badge" [class]="'badge s-' + status.toLowerCase()">{{ label }}</span>`,
  styles: [
    `
      .badge {
        display: inline-block;
        padding: 0.2rem 0.65rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .s-placed { background: var(--blue-bg); color: var(--blue-fg); }
      .s-packed { background: var(--amber-bg); color: var(--amber-fg); }
      .s-shipped { background: var(--green-bg); color: var(--green-fg); }
      .s-cancelled { background: var(--red-bg); color: var(--red-fg); }
    `,
  ],
})
export class StatusBadgeComponent {
  @Input({ required: true }) status!: OrderStatus;

  get label(): string {
    return STATUS_LABELS[this.status] ?? this.status;
  }
}
