# Commerce Order Console — Fynd Hackathon Submission

A browser-based console that gives store operations staff one place to **create, find, and update phone orders**. Staff can browse a live catalogue with stock levels, build multi-item orders with a running total, submit them, then track fulfilment through **Placed → Packed → Shipped** with server-side validation and exactly-once stock consistency.

> **Local-only submission.** No deployment, no login, no cloud account, no external database, and no environment variables are required. Everything runs on `localhost` with SQLite.

---

## 📑 Table of Contents

1. [What it does](#what-it-does)
2. [Visual overview](#-visual-overview)
3. [Tech stack](#tech-stack)
4. [Prerequisites](#prerequisites)
5. [Full local setup (Windows PowerShell)](#full-local-setup-windows-powershell)
6. [Seed data](#seed-data)
7. [Local URLs](#local-urls)
8. [API endpoint verification](#api-endpoint-verification)
9. [User walkthrough — test the full flow](#user-walkthrough--test-the-full-flow)
10. [API endpoints](#api-endpoints)
11. [Consistency & validation guarantees](#consistency--validation-guarantees)
12. [Running the automated tests](#running-the-automated-tests)
13. [Troubleshooting](#troubleshooting)
14. [Project structure](#project-structure)

---

## 📊 Visual Overview

### Architecture

```mermaid
flowchart LR
    subgraph Frontend["Angular frontend (localhost:4200)"]
      Cat[Catalogue] --> Api[ApiService]
      Ord[Orders] --> Api
      Det[Order Detail] --> Api
    end
    Api -->|HTTP JSON| Views[Django views]
    subgraph Backend["Django backend (localhost:8000)"]
      Views --> Models[Models: Product / Order / OrderItem]
      Models --> DB[(SQLite db.sqlite3)]
    end
```

### Order placement (atomic stock deduction)

```mermaid
sequenceDiagram
    participant U as User
    participant C as Catalogue
    participant A as ApiService
    participant V as order_create view
    participant D as Database

    U->>C: Add to Order / Place Order
    C->>A: POST /api/orders/create/ {items}
    A->>V: HTTP JSON
    V->>D: transaction.atomic + select_for_update(products)
    alt stock sufficient for all items
      V->>D: Create order + items, deduct stock
      V-->>A: 201 full order detail
      A-->>C: order reference
      C-->>U: success, redirect to Orders
    else any item unavailable
      V-->>A: 400 error, no stock changed
      A-->>C: error message
      C-->>U: error shown, stock unchanged
    end
```

### Cancellation (exactly-once stock restore)

```mermaid
sequenceDiagram
    participant U as User
    participant O as Orders / Detail
    participant V as order_cancel view
    participant D as Database

    U->>O: Cancel (Placed/Packed only)
    O->>V: POST /api/orders/{id}/cancel/
    V->>D: lock order row, recheck status
    alt status is PLACED or PACKED
      V->>D: status=CANCELLED, atomic F() stock restore
      V-->>O: 200 cancelled order
      O-->>U: success message
    else already cancelled/shipped
      V-->>O: 400 error
      O-->>U: error shown, stock untouched
    end
```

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
- **Testing:** Django Test Framework (41 backend test methods; 38 run on SQLite, 3 MySQL-only concurrency tests skipped) · Jasmine/Karma (29 frontend specs)
- **CORS:** `django-cors-headers` allows the Angular dev server (`http://localhost:4200`)

---

## Prerequisites

- Python 3.10+ (with `pip`) — required by Django 5.1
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
| Products API endpoint | http://localhost:8000/api/products/ |

The frontend API base URL is defined once in `frontend/src/environments/environment.ts` (`http://localhost:8000/api`) and consumed by `ApiService` for every component.

---

## API endpoint verification

With the Django server running, verify the API in PowerShell (`Invoke-RestMethod` parses the JSON responses for you):

```powershell
# Products (should list the 5 seeded products)
Invoke-RestMethod http://localhost:8000/api/products/

# Orders (should return { "orders": [...] })
Invoke-RestMethod http://localhost:8000/api/orders/

# Create an order (Wireless Mouse id=1, quantity 2)
Invoke-RestMethod -Method POST -ContentType "application/json" `
  -Body '{"items": [{"product_id": 1, "quantity": 2}]}' `
  -Uri http://localhost:8000/api/orders/create/

# Order detail (replace {id} with the id from the create response)
Invoke-RestMethod http://localhost:8000/api/orders/{id}/

# Cancel the order (restores stock)
Invoke-RestMethod -Method POST -Uri http://localhost:8000/api/orders/{id}/cancel/

# Status transition Placed -> Packed
Invoke-RestMethod -Method POST -ContentType "application/json" `
  -Body '{"status": "PACKED"}' `
  -Uri http://localhost:8000/api/orders/{id}/transition/
```

> `Invoke-RestMethod` throws on HTTP errors (400/404) — that is expected for the rejected-order and invalid-transition checks in the walkthrough below.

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

> **SQLite concurrency note:** SQLite does **not** provide row-level locking — `select_for_update()` is a no-op on SQLite and writes are serialised at table level. The dedicated concurrency tests (`OrderConcurrencyTests`) therefore require MySQL and are **skipped** in the default local SQLite setup; run them with MySQL only if you need to verify concurrent behaviour. The local SQLite setup remains the default for this submission.

---

## Running the automated tests

### Backend (Terminal 1, venv active)

```powershell
cd backend
python manage.py test products orders -v 2
```

**41 backend test methods** covering product stock logic, order placement and rejection paths, status transitions, cancellation and exactly-once restore, search/filter, and order detail. Under the default SQLite configuration **38 execute** and **3 concurrency tests are skipped** (they require MySQL).

The judging-required scenarios map to these existing tests (executed with `python manage.py test products orders` — 38 executed, 3 skipped, all passing):

- **Successful order placement** — `orders.tests.OrderCreationTests.test_successful_placement_creates_order_and_deducts_stock`
- **Insufficient stock** — `orders.tests.OrderCreationTests.test_insufficient_stock_rejects_whole_order_and_leaves_stock_untouched`
- **Invalid state transitions** — `orders.tests.OrderTransitionTests.test_skipped_transition_placed_to_shipped_is_rejected`, `test_transition_to_cancelled_is_rejected_use_cancel_endpoint`, `test_transition_from_cancelled_is_rejected`

### Frontend (Terminal 2)

```powershell
cd frontend
npm install
npm test -- --watch=false --browsers=ChromeHeadless
```

**29 specs** covering the catalogue (auto-load, empty state, error + retry, stock guards, totals), orders (auto-load, empty filters, clear filters, search debounce, status filter, pipeline survives API errors, cancel/decline), and order detail (load, 404, invalid id, no infinite spinner, transitions, cancel).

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