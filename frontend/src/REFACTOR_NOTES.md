# Frontend refactor notes

Drop this `src/` over your Angular project's `src/` (Angular 22 (your package.json): standalone, signals, zoneless-safe).
The API contract is unchanged. The base URL is in `app/core/api.config.ts` (`http://localhost:8000/api`).

```
app/
  core/        api.service · cart.service · toast.service · confirm.service · api.config
  models/      product · order (status types, labels, UI transition hints)
  shared/      status-badge · toast-container · confirm-dialog
  features/
    catalogue/     catalogue page · product-card · cart-panel
    orders/        list with debounced search + status filter
    order-detail/  items, total, fulfilment stepper, advance / cancel
  app.component · app.routes · app.config
```

## Bugs fixed
| Symptom | Cause | Fix |
|---|---|---|
| Nav tabs did nothing | `routerLink` used without importing `RouterLink` / `RouterLinkActive` | Imported in the shell |
| "Order placed" message never appeared | `clearOrder()` nulled the success message straight after setting it | Global toast service; cart cleared separately; navigates to the new order |
| "Apply" on order detail did nothing | `<select>` had no default value, so `newStatus` was `''` | Explicit "Mark as packed / shipped" button |
| Stock/cart stale after a rejected order | Catalogue never reloaded | Reload + reconcile cart on every failure |
| Opaque errors | Only handled one error body shape | Handles `error`/`detail`/`message`/field errors, and "API unreachable" (status 0) |
| Out-of-order search results | Each request fired independently | Debounce + `switchMap` cancels stale requests |
| Money shown wrongly if API sends strings | DRF Decimals are strings | Normalised to numbers in `ApiService` |
| `window.confirm`, per-page message boxes | — | Native `<dialog>` confirm + shared toasts |

The server remains the authority on transitions and stock; client-side checks are UX hints only.
