import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="toasts" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="toast" [class]="'toast ' + toast.kind" [attr.role]="toast.kind === 'error' ? 'alert' : 'status'">
          <span>{{ toast.message }}</span>
          <button type="button" aria-label="Dismiss" (click)="toasts.dismiss(toast.id)">✕</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toasts {
        position: fixed;
        right: 1rem;
        bottom: 1rem;
        z-index: 1000;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        width: min(26rem, calc(100vw - 2rem));
      }
      .toast {
        display: flex;
        gap: 0.75rem;
        align-items: flex-start;
        justify-content: space-between;
        padding: 0.8rem 1rem;
        border-radius: var(--radius);
        border: 1px solid;
        box-shadow: var(--shadow-lg);
        font-size: 0.92rem;
        font-weight: 500;
        background: var(--surface);
      }
      .toast.success { border-color: var(--green-bd); background: var(--green-bg); color: var(--green-fg); }
      .toast.error { border-color: var(--red-bd); background: var(--red-bg); color: var(--red-fg); }
      .toast.info { border-color: var(--blue-bd); background: var(--blue-bg); color: var(--blue-fg); }
      button {
        background: none;
        border: none;
        color: inherit;
        cursor: pointer;
        opacity: 0.6;
        font-size: 0.9rem;
        padding: 0;
      }
      button:hover { opacity: 1; }
    `,
  ],
})
export class ToastContainerComponent {
  protected readonly toasts = inject(ToastService);
}
