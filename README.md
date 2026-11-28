# Commerce Order Console — Fynd Hackathon Submission

A browser-based console that gives store operations staff one place to **create, find, and update phone orders**. Staff can browse a live catalogue with stock levels, build multi-item orders with a running total, submit them, then track fulfilment through **Placed → Packed → Shipped** with server-side validation and exactly-once stock consistency.

> **No login, no payments, no cloud deployment required.** Runs entirely on `localhost`.

---

## 📑 Table of Contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Backend setup & run](#backend-setup--run)
5. [Frontend setup & run](#frontend-setup--run)
6. [Seed data](#seed-data)
7. [User walkthrough](#user-walkthrough)
8. [API endpoints](#api-endpoints)
9. [Consistency & validation guarantees](#consistency--validation-guarantees)
10. [Acceptance examples (verified)](#acceptance-examples-verified)
11. [Running the automated tests](#running-the-automated-tests)
12. [Login / signup decision](#login--signup-decision)
13. [Project structure](#project-structure)

---

## What it does

| Feature | How it works |
|---|---|
| **Create orders** | Browse the catalogue with live stock levels. Add multiple products with quantities, see a running total, and submit the order. |
| **Find orders** | Search the order list by reference and filter by status. Open a detail view showing items, quantities, prices, subtotals, total, and current status. |
| **Manage fulfilment** | Advance orders **Placed → Packed → Shipped**. Cancel from Placed or Packed (restores stock). Invalid or skipped transitions are rejected by the server. |
| **Stock consistency** | Stock is deducted atomically on placement and restored exactly once on cancellation. A failed multi-item order leaves all stock unchanged. |

---

## Tech stack

- **Backend:** Python Django 5.1 + SQLite (default, no server required) / MySQL optional
- **Frontend:** Angular 22.3 (Standalone Components)
- **Testing:** Django Test Framework (41 backend tests) · Jasmine/Karma (27 frontend specs)
- **CORS:** `django-cors-headers` so the Angular dev server (`:4200`) can call the API (`:8000`)

---

## Prerequisites

- Python 3.8+
- Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` and npm (required by Angular 22; Node 18 is **not** supported)

---

## Backend setup & run

```bash
# 1. Go into the backend folder
cd backend

# 2. Install Python dependencies
pip install -r requirements.txt

# 3. Run database migrations
python manage.py migrate

# 4. Seed the catalogue (5 products, including one out-of-stock item)
python seed.py

# 5. Start the server
python manage.py runserver 8000
```

The API is available at `http://localhost:8000/api/` — **no authentication required**.

---

## Frontend setup & run

```bash
# 1. Go into the frontend folder
cd frontend

# 2. Install dependencies
npm install

# 3. Start the development server
npm start
```

The console is available at `http://localhost:4200`.

---

## Seed data

`seed.py` creates a synthetic catalogue with **5 products**, including **one out-of-stock item**:

| # | Product | SKU | Price | Stock |
|---|---|---|---|---|
| 1 | Wireless Mouse | WK-MOUSE-001 | $29.99 | 50 |
| 2 | Mechanical Keyboard | MK-KBD-002 | $89.99 | 25 |
| 3 | USB-C Hub | USB-HUB-003 | $45.00 | **0 (OUT OF STOCK)** |
| 4 | Webcam 1080p | WC-CAM-004 | $79.99 | 15 |
| 5 | Laptop Stand | LS-STAND-005 | $39.99 | 30 |

The script is idempotent — re-running it won't duplicate products.

---

## User walkthrough

### 1. Create an order (Catalogue)
1. Open `http://localhost:4200/catalogue`.
2. You'll see all products with live stock levels. The out-of-stock item (USB-C Hub) is marked **"OUT OF STOCK"** and cannot be added.
3. Enter a quantity next to a product and click **Add to Order**.
4. The Order Summary panel lists each item, its line total, and the **grand total**.
5. Click **Place Order** to submit. The server validates stock atomically: if any item is unavailable, the whole order is rejected and no stock changes.
6. You're redirected to the Orders list showing your new order (status: **Placed**).

### 2. Find an order (Orders list)
1. Open `http://localhost:4200/orders`.
2. Use the **search box** to filter by order reference.
3. Use the **status filter** dropdown (All / Placed / Packed / Shipped / Cancelled).
4. Click **Details** on any row, or **Cancel** (only shown for Placed / Packed orders).

### 3. View order detail
The detail page shows:
- Order reference, status badge, created/updated timestamps
- A table of items: product, SKU, quantity, unit price, subtotal
- Order total

### 4. Manage fulfilment (Order detail)
From the **Fulfilment Actions** panel you can:
- **Change status:** Placed → Packed → Shipped (one step at a time)
- **Cancel order:** available only when Placed or Packed; restores stock

If you try an invalid transition (e.g. Placed → Shipped, or cancelling a Shipped order), the server rejects it with an error message shown in the UI.

---

## API endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/products/` | List all products with stock levels |
| GET | `/api/products/{id}/` | Get a single product's details |
| GET | `/api/orders/` | List orders (`?search=`, `?status=`) |
| POST | `/api/orders/create/` | Create an order with multiple items |
| GET | `/api/orders/{id}/` | Order detail with items, quantities, total, status |
| POST | `/api/orders/{id}/cancel/` | Cancel (Placed/Packed only), restores stock |
| POST | `/api/orders/{id}/transition/` | Change status (Placed→Packed→Shipped) |

### API base URL configuration (frontend)

- **Development** (`src/environments/environment.ts`): `http://localhost:8000/api`
- **Production** (`src/environments/environment.prod.ts`, swapped in by `angular.json` `fileReplacements` during `ng build`): `/api` — i.e. the deployed Django backend is expected behind the same origin (reverse proxy). If the API lives on a different origin, set its full URL in `environment.prod.ts` and rebuild.

### Backend deployment configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | insecure dev-only fallback | **Always set in production** |
| `DEBUG` | `False` | Set `True` only for local development |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Comma-separated hosts |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` | Comma-separated frontend origins |
| `USE_MYSQL` | `False` | `True` to use MySQL instead of SQLite |

Example create-order body:
```json
{
  "items": [
    { "product_id": 1, "quantity": 2 },
    { "product_id": 4, "quantity": 1 }
  ]
}
```

---

## Consistency & validation guarantees

1. **Atomic order creation** — Stock checks and deductions happen inside `transaction.atomic()` with `select_for_update()`. If *any* item is unavailable, the entire order is rejected and **no stock is changed**.
2. **Exactly-once stock restore** — Cancellation restores stock once, guarded by a `_stock_deducted` flag, using an atomic `F()` expression so a concurrent placement cannot be overwritten (no lost update). Repeated cancellation is rejected and cannot inflate stock.
3. **Server-side transitions** — Only `Placed → Packed → Shipped` and cancellation (Placed/Packed only) are allowed. Skipped or invalid transitions return HTTP 400, even if the UI hides those buttons.
4. **Persistence** — All data lives in the database (`db.sqlite3`) and survives app restarts.

> **Concurrency note:** `select_for_update()` provides row-level locking on MySQL (enable with `USE_MYSQL=true`). SQLite is the zero-setup default but has no row-level locking — it serialises writes at table level — so the concurrent-request tests (`OrderConcurrencyTests`) are skipped unless the suite runs against MySQL.

---

## Acceptance examples (verified against the live server)

### Example 1 — Insufficient stock rejects the whole order
- Product A (Wireless Mouse) has 5 units; Product B (USB-C Hub) has 0.
- Order for **2× A + 1× B** → HTTP 400 `"Insufficient stock for USB-C Hub."`
- Result: A still has 5 units; **no order is created**.

### Example 2 — Cancel restores stock exactly once
- Place an order for **2× A** → A drops from 5 to 3.
- **Cancel** → A restored to 5.
- **Repeat the cancellation** → HTTP 400 `"Cannot cancel order in CANCELLED status."`; A stays at 5 (not increased again).

Both examples were tested via real HTTP calls to the running API.

---

## Running the automated tests

```bash
cd backend
python manage.py test products orders -v 2
```

**41 tests** covering:
- Product stock logic (deduct / insufficient / restore)
- Successful order placement with stock deduction
- Insufficient-stock rejection leaving stock unchanged
- Unknown product / empty items / invalid quantity rejection
- Valid and skipped status transitions (server-side rejection)
- Cancellation from Placed and Packed restoring stock
- Repeated cancellation not inflating stock
- Order list search by reference and status filter
- Order detail (items, quantities, total, status)
- Concurrent order placement / cancellation / transitions (skipped on SQLite; requires MySQL)

Frontend specs (27, Jasmine + Karma):

```bash
cd frontend
npm install
npm test -- --watch=false --browsers=ChromeHeadless
```

Covers the catalogue (stock guards, totals), orders list (search debounce, status filter, cancel/decline), and order detail (transitions, cancel, 404 error state).

---

## Login / signup decision

An earlier version of this repo included login/signup. Per the task requirements (**"No login required"**) and the judging criteria, authentication has been **removed from the console**. The catalogue, order creation, order list/detail, cancellation, and transitions are all open and immediately usable by store staff with no credentials. The backend `accounts` app is retained in the codebase but no longer gates any console endpoint.

---

## Project structure

```
order-console-fynd-hackathon/
├── README.md
├── backend/
│   ├── manage.py
│   ├── seed.py                 # Catalogue seeder (5 products)
│   ├── requirements.txt
│   ├── db.sqlite3              # Local database (survives restarts)
│   ├── orderconsole/           # Django project settings & URLs
│   │   └── settings.py
│   ├── products/               # Product model, views, tests
│   │   ├── models.py
│   │   ├── views.py
│   │   └── tests.py
│   ├── orders/                 # Order/OrderItem models, views, tests
│   │   ├── models.py
│   │   ├── views.py
│   │   ├── urls.py
│   │   └── tests.py
│   └── accounts/               # Retained, no longer used by console
└── frontend/
    ├── package.json
    ├── angular.json
    └── src/
        ├── app/
        │   ├── components/
        │   │   ├── catalogue/          # Product list + order builder
        │   │   ├── orders/             # Order list, search, status filter
        │   │   └── order-detail/       # Items, total, fulfilment actions
        │   ├── services/
        │   │   └── api.service.ts      # HTTP client (no auth)
        │   └── models/
        │       ├── product.ts
        │       └── order.ts
        └── main.ts                   # Bootstrap + routes
```

---

## Quick start (one-liners)

```bash
# Backend
cd backend && pip install -r requirements.txt && python manage.py migrate && python seed.py && python manage.py runserver 8000

# Frontend (new terminal)
cd frontend && npm install && npm start
```

Then open **http://localhost:4200**.
