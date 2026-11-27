import { Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { ConfirmService } from '../core/confirm.service';

/**
 * Renders requests made through ConfirmService using the native <dialog>
 * element, which provides focus trapping and Escape-to-close for free.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    <dialog #dlg (cancel)="onNativeCancel($event)" (click)="onBackdropClick($event)">
      @if (confirm.request(); as req) {
        <div class="body">
          <h2>{{ req.title }}</h2>
          <p>{{ req.message }}</p>
          <div class="actions">
            <button type="button" class="btn" (click)="confirm.answer(false)">
              {{ req.cancelLabel ?? 'Cancel' }}
            </button>
            <button type="button" class="btn" [class.btn-danger]="req.danger" [class.btn-primary]="!req.danger"
                    (click)="confirm.answer(true)">
              {{ req.confirmLabel ?? 'Confirm' }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styles: [
    `
      dialog {
        border: none;
        padding: 0;
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-lg);
        width: min(26rem, calc(100vw - 2rem));
        color: var(--text);
      }
      dialog::backdrop { background: rgba(15, 23, 42, 0.5); }
      .body { padding: 1.5rem; }
      h2 { margin: 0 0 0.5rem; font-size: 1.15rem; }
      p { margin: 0 0 1.5rem; color: var(--text-muted); line-height: 1.5; }
      .actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
    `,
  ],
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
  @ViewChild('dlg', { static: true }) private dlg!: ElementRef<HTMLDialogElement>;

  constructor() {
    effect(() => {
      const open = this.confirm.request() !== null;
      const el = this.dlg.nativeElement;
      if (open && !el.open) el.showModal();
      if (!open && el.open) el.close();
    });
  }

  protected onNativeCancel(event: Event): void {
    event.preventDefault(); // we close it ourselves via the effect
    this.confirm.answer(false);
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dlg.nativeElement) this.confirm.answer(false);
  }
}
