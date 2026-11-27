import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

/** Promise-based replacement for window.confirm(), rendered by <app-confirm-dialog>. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly _request = signal<ConfirmRequest | null>(null);
  readonly request = this._request.asReadonly();

  ask(options: ConfirmOptions): Promise<boolean> {
    this._request()?.resolve(false);
    return new Promise<boolean>((resolve) => this._request.set({ ...options, resolve }));
  }

  answer(confirmed: boolean): void {
    const current = this._request();
    this._request.set(null);
    current?.resolve(confirmed);
  }
}
