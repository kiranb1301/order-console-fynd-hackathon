import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="app-container">
      <header class="app-header">
        <h1>📦 Order Console</h1>
        <span class="version">v1.0.0</span>
      </header>
      <nav class="app-nav">
        <a routerLink="/catalogue" routerLinkActive="active">Catalogue</a>
        <a routerLink="/orders" routerLinkActive="active">Orders</a>
      </nav>
      <main class="app-main">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .app-container {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f5f5f7;
    }
    .app-header {
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      color: white;
      padding: 1.5rem 2rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .app-header h1 {
      margin: 0;
      font-size: 1.5rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .version {
      font-size: 0.8rem;
      opacity: 0.7;
      background: rgba(255,255,255,0.1);
      padding: 0.25rem 0.75rem;
      border-radius: 12px;
    }
    .app-nav {
      background: white;
      border-bottom: 1px solid #e0e0e0;
      padding: 0 2rem;
      display: flex;
      gap: 0;
    }
    .app-nav a {
      padding: 1rem 1.5rem;
      text-decoration: none;
      color: #374151;
      font-weight: 500;
      border-bottom: 2px solid transparent;
      transition: all 0.2s;
      cursor: pointer;
    }
    .app-nav a:hover {
      background: #f8f9fa;
      color: #1a1a2e;
      text-decoration: underline;
    }
    .app-nav a.active {
      color: #2563eb;
      border-bottom-color: #2563eb;
      font-weight: 600;
    }
    .app-main {
      flex: 1;
      padding: 2rem;
      max-width: 1200px;
      margin: 0 auto;
      width: 100%;
    }
  `]
})
export class AppComponent {
  title = 'Order Console';
}