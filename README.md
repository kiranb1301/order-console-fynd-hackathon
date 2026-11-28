# Commerce Order Console — Fynd Hackathon Submission

A browser-based console that gives store operations staff one place to **create, find, and update phone orders**. Staff can browse a live catalogue with stock levels, build multi-item orders with a running total, submit them, then track fulfilment through **Placed → Packed → Shipped** with server-side validation and exactly-once stock consistency.

> **Local-only submission.** No deployment, no login, no cloud account, no external database, and no environment variables are required. Everything runs on `localhost` with SQLite.

---

## 📑 Table of Contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Full local setup (Windows PowerShell)](#full-local-setup-windows-powershell)
5. [Seed data](#seed-data)
6. [Local URLs](#local-urls)
7. [API endpoint verification](#api-endpoint-verification)
8. [User walkthrough — test the full flow](#user-walkthrough--test-the-full-flow)
9. [API endpoints](#api-endpoints)
10. [Consistency & validation guarantees](#consistency--validation-guarantees)
11. [Running the automated tests](#running-the-automated-tests)
12. [Troubleshooting](#troubleshooting)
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

- **Backend:** Python Django 5.1 + SQLite (file-based `db.sqlite3`, no server required)
- **Frontend:** Angular 22.3 (Standalone Components), calling the API at `http://localhost:8000/api` via the shared `ApiService`
- **Testing:** Django Test Framework (41 backend tests) · Jasmine/Karma (28 frontend specs)
- **CORS:** `django-cors-headers` allows the Angular dev server (`http://localhost:4200`)

---

## Prerequisites

- Python 3.8+ (with `pip`)
- Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` and npm (required by Angular 22; Node 18 is **not** supported)
- Windows PowerShell (commands below are PowerShell; macOS/Linux equivalents are noted where they differ)

No other accounts, keys, or services are needed.

---

## Full local setup (Windows PowerShell)

Run these from the repository root (`order-console-fynd-hackathon`). Use **two terminals**: one for the backend, one for the frontend.

### Backend (Terminal 1)

```powershell
# 1. Enter the backend folder
cd backend

# 2. Create and activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 3. Install Python dependencies
pip install -r requirements.txt

# 4. Create the local SQLite database (db.sqlite3)
python manage.py migrate

# 5. Seed the catalogue (5 products, incl. one out-of-stock item)
python seed.py

# 6. Start the Django API server
python manage.py runserver 8000
```

The API is now available at `http://localhost:8000/api/` — no authentication required.

> If PowerShell blocks the activation script, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` once in that terminal, or activate with `& .\.venv\Scripts\Activate.ps1`.
> On macOS/Linux: `python3 -m venv .venv && source .venv/bin/activate`.

### Frontend (Terminal 2)

```powershell
# 1. Enter the frontend folder (from the repository root)
cd frontend

# 2. Install npm dependencies
npm install

# 3. Start the Angular dev server
npm start
```

The console is now available at **http://localhost:4200** (the catalogue is the home page).

---

## Seed data

`python seed.py` creates a synthetic catalogue with **5 products**, including **one out-of-stock item**:

| # | Product | SKU | Price | Stock |
|---|---|---|---|---|
| 1 | Wireless Mouse | WK-MOUSE-001 | $29.99 | 50 |
| 2 | Mechanical Keyboard | MK-KBD-002 | $89.99 | 25 |
| 3 | USB-C Hub | USB-HUB-003 | $45.00 | **0 (OUT OF STOCK)** |
| 4 | Webcam 1080p | WC-CAM-004 | $79.99 | 15 |
| 5 | Laptop Stand | LS-STAND-005 | $39.99 | 30 |

The script is idempotent — re-running it won't duplicate products.

---

## Local URLs

| Service | URL |
|---|---|
| Frontend (Order Console) | http://localhost:4200 |
| Backend API | http://localhost:8000/api/ |
| API browsable root | http://localhost:8000/api/products/ |

The frontend API base URL is defined once in `frontend/src/environments/environment.ts` (`http://localhost:8000/api`) and consumed by `ApiService` for every component.

---

## API endpoint verification

With the Django server running, verify the API in PowerShell:

```powershell
# Products (should list the 5 seeded products)
curl http://localhost:8000/api/products/

# Orders (should return { "orders": [...] })
curl http://localhost:8000/api/orders/

# Create an order (Wireless Mouse id=1, quantity 2)
curl -X POST http://localhost:8000/api/orders/create/ -H "Content-Type: application/json" -Body '{"items": [{"product_id": 1, "quantity": 2}]}'

# Order detail (replace {id} with the id from the create response)
curl http://localhost:8000/api/orders/{id}/

# Cancel the order (restores stock)
curl -X POST http://localhost:8000/api/orders/{id}/cancel/

# Status transition Placed -> Packed
curl -X POST http://localhost:8000/api/orders/{id}/transition/ -H "Content-Type: application/json" -Body '{"status": "PACKED"}'
```

> In `curl.exe` on Windows, use `-Body` (PowerShell alias) or `--data` with single-quoted JSON as shown.

---

## User walkthrough — test the full flow

### 1. Catalogue loads automatically
Open http://localhost:4200 — the catalogue loads products immediately on page init (no button click needed). The out-of-stock USB-C Hub is marked **"OUT OF STOCK"** and cannot be added.

### 2. Orders load automatically
Open http://localhost:4200/orders — all orders load immediately, **without clicking Clear Filters**. Empty search and "All Status" mean *all orders*.

### 3. Search
Type an order reference (e.g. `ORD-`) in the search box and press Enter — the list filters after a short debounce. Search and the status dropdown work independently and never overwrite each other with stale results.

### 4. Filter by status
Pick Placed / Packed / Shipped / Cancelled in the status dropdown — the list reloads with that filter.

### 5. Clear filters
Click **Clear Filters** — both filters reset and all orders reload.

### 6. Order detail
Click **Details** (or a row) on any order — the detail page loads via `GET /api/orders/{id}/` showing items, quantities, prices, subtotals, total, and status. Invalid or nonexistent order IDs show an error state with **Retry** and **Back to Orders** — never an infinite spinner.

### 7. Create a new order
Go to **New order** (catalogue), set quantities, **Add to Order**, review the summary total, **Place Order** — you are redirected to the Orders list with the new order (status Placed).

### 8. Cancel and verify stock restoration
On a Placed/Packed order, click **Cancel** and confirm — status becomes Cancelled and stock is restored exactly once. Cancelling again is rejected by the server. Invalid transitions (e.g. Placed → Shipped) are rejected with a visible error message.

Every API failure (backend down, timeout, 404) shows a useful error message with a **Retry** option, and loading always ends after success, failure, or timeout.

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
4. **Persistence** — All data lives in the local `db.sqlite3` file and survives app restarts.

> **SQLite note:** SQLite has no row-level locking, so the concurrent-request tests (`OrderConcurrencyTests`) are skipped in the default local setup; the exactly-once guarantees above still hold (verified under a live race).

---

## Running the automated tests

### Backend (Terminal 1, venv active)

```powershell
cd backend
python manage.py test products orders -v 2
```

**41 tests** covering product stock logic, order placement and rejection paths, status transitions, cancellation and exactly-once restore, search/filter, and order detail. (3 concurrency tests are skipped on SQLite.)

### Frontend (Terminal 2)

```powershell
cd frontend
npm install
npm test -- --watch=false --browsers=ChromeHeadless
```

**28 specs** covering the catalogue (auto-load, empty state, error + retry, stock guards, totals), orders (auto-load, empty filters, clear filters, search debounce, status filter, pipeline survives API errors, cancel/decline), and order detail (load, 404, invalid id, no infinite spinner, transitions, cancel).

### Development build

```powershell
cd frontend
npx ng build --configuration development
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **Port 8000 already in use** | Another process (or a previous server) holds the port: `Get-NetTCPConnection -LocalPort 8000` to find it, stop it, or run `python manage.py runserver 8001` and update `environment.ts` to match. |
| **Port 4200 already in use** | Stop the old dev server, or run `npx ng serve --port 4300` and open that port. |
| **CORS errors in the browser** | The frontend must be opened at `http://localhost:4200` (CORS allows exactly that origin). If you changed the port, add it to `CORS_ALLOWED_ORIGINS` in `backend/orderconsole/settings.py`. |
| **Catalogue is empty / "No products available"** | The database has no seed data: run `python manage.py migrate` then `python seed.py` in the backend folder. |
| **"Cannot reach the API server"** | The Django backend is not running: start it with `python manage.py runserver 8000` in Terminal 1. |
| **PowerShell activation script blocked** | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` once in that terminal. |
| **Node 18 errors during `npm install`** | Angular 22 requires Node `^22.22.3 || ^24.15.0 || >=26.0.0` — upgrade Node. |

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
│   ├── orders/                 # Order/OrderItem models, views, tests
│   └── accounts/               # Retained, not used by the console
└── frontend/
    ├── package.json
    ├── angular.json
    └── src/
        ├── environments/
        │   └── environment.ts     # API base URL: http://localhost:8000/api
        ├── app/
        │   ├── components/
        │   │   ├── catalogue/     # Product list + order builder
        │   │   ├── orders/        # Order list, search, status filter
        │   │   └── order-detail/  # Items, total, fulfilment actions
        │   ├── services/
        │   │   └── api.service.ts # Shared HTTP client (no auth)
        │   └── models/
        │       ├── product.ts
        │       └── order.ts
        └── main.ts                # Bootstrap + routes
```

---

## Quick start (one-liners)

```powershell
# Backend (Terminal 1)
cd backend; python -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt; python manage.py migrate; python seed.py; python manage.py runserver 8000

# Frontend (Terminal 2)
cd frontend; npm install; npm start
```

Then open **http://localhost:4200**.