import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { CartService } from './core/cart.service';
import { ConfirmDialogComponent } from './shared/confirm-dialog.component';
import { ToastContainerComponent } from './shared/toast-container.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastContainerComponent, ConfirmDialogComponent],
  template: `
    <header class="app-header">
      <div class="inner">
        <a routerLink="/catalogue" class="brand">
          <span class="logo" aria-hidden="true">📦</span>
          <span>Order Console</span>
        </a>
        <nav aria-label="Main">
          <a routerLink="/catalogue" routerLinkActive="active">
            New order
            @if (cart.count() > 0) {
              <span class="pill" [attr.aria-label]="cart.count() + ' items in current order'">{{ cart.count() }}</span>
            }
          </a>
          <a routerLink="/orders" routerLinkActive="active">Orders</a>
        </nav>
      </div>
    </header>

    <main class="app-main">
      <router-outlet />
    </main>

    <app-toast-container />
    <app-confirm-dialog />
  `,
  styles: [
    `
      :host { display: block; min-height: 100vh; }
      .app-header {
        background: var(--ink);
        color: #fff;
        position: sticky;
        top: 0;
        z-index: 20;
      }
      .inner {
        max-width: var(--page-width);
        margin: 0 auto;
        padding: 0 1.5rem;
        display: flex;
        align-items: stretch;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        padding: 0.9rem 0;
        color: #fff;
        text-decoration: none;
        font-weight: 700;
        font-size: 1.1rem;
      }
      nav { display: flex; }
      nav a {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0 1.1rem;
        color: rgba(255, 255, 255, 0.72);
        text-decoration: none;
        font-weight: 500;
        border-bottom: 3px solid transparent;
        transition: color 0.15s, background 0.15s;
      }
      nav a:hover { color: #fff; background: rgba(255, 255, 255, 0.06); }
      nav a.active { color: #fff; border-bottom-color: var(--accent-soft); }
      .pill {
        background: var(--accent);
        color: #fff;
        border-radius: 999px;
        min-width: 1.35rem;
        padding: 0.05rem 0.4rem;
        font-size: 0.75rem;
        font-weight: 700;
        text-align: center;
      }
      .app-main {
        max-width: var(--page-width);
        margin: 0 auto;
        padding: 1.75rem 1.5rem 4rem;
      }
    `,
  ],
})
export class AppComponent {
  protected readonly cart = inject(CartService);
}
