# Stockyard ERP: inventory and purchasing dashboard

A full-stack inventory and purchasing system for a construction materials yard. Site crews draw lumber, rebar, drywall and fasteners every day. Stockyard tracks what's on hand, flags what's running low, turns those alerts into purchase orders and receives deliveries back into stock, all with a full audit trail.

I built it as a portfolio project based on my work as an ERP Software Specialist in construction. It covers the everyday workflow I support there: stock counts, issuing material to jobs, reorder points and supplier POs.

**Stack:** React 19 · TypeScript · Vite · Recharts | ASP.NET Core 8 Web API · C# · Entity Framework Core · SQLite (SQL Server-ready) | xUnit · ClosedXML

**Live demo:** _add your link here_ (runs fully in the browser with demo data)

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **Dashboard:** inventory value, items to reorder, open PO commitments, monthly received vs issued chart, stock value by category, top materials used, and recent activity.
- **Inventory:** search by name, SKU or location; filter by category or "needs reorder"; stock-level bars; add and edit products.
- **Stock movements:** receive stock, issue it to a job site, or record a cycle count. Every change writes a ledger entry, and the API blocks issuing more than is on hand.
- **Low-stock alerts:** items at or below their reorder level, ranked Out of stock › Urgent › Reorder soon. The suggested quantity accounts for stock already on open orders.
- **One-click reorders:** generates one draft purchase order per supplier from the current alerts.
- **Purchase orders:** Draft → Submitted → Received (or Cancelled). Receiving updates on-hand quantities and unit cost in one database transaction. Late deliveries are flagged.
- **Suppliers:** contacts, lead times, product counts and open orders.
- **Exports:** inventory to CSV, or to a formatted Excel workbook (frozen header, auto-filter, currency formats, highlighted reorder rows, and a second sheet for purchase orders).
- **Demo mode:** the same React app can run with no backend. It uses an in-browser store that mirrors the API's business rules, which makes it easy to host as a static demo.

| Inventory | Adjust stock |
|---|---|
| ![Inventory](docs/screenshots/inventory.png) | ![Adjust stock](docs/screenshots/adjust-stock.png) |
| **Low-stock alerts** | **Purchase order** |
| ![Alerts](docs/screenshots/alerts.png) | ![PO detail](docs/screenshots/po-detail.png) |
| **Suppliers** | **Stock ledger** |
| ![Suppliers](docs/screenshots/suppliers.png) | ![Ledger](docs/screenshots/ledger.png) |

## Architecture

```
stockyard-erp/
├── backend/
│   ├── Stockyard.Api/              ASP.NET Core 8 Web API
│   │   ├── Controllers/            Thin REST controllers
│   │   ├── Services/
│   │   │   ├── InventoryService.cs Business rules: stock, alerts, PO lifecycle, dashboard
│   │   │   └── ExportService.cs    CSV + Excel (ClosedXML)
│   │   ├── Models/Entities.cs      Supplier, Product, StockMovement, PurchaseOrder(+Line)
│   │   ├── Dtos/                   Request/response contracts with validation
│   │   └── Data/                   EF Core DbContext, seeder, seed-data.json
│   └── Stockyard.Api.Tests/        xUnit tests against in-memory SQLite
└── frontend/                       React + TypeScript (Vite)
    └── src/
        ├── api/                    Typed API client + in-browser demo store
        ├── pages/                  Dashboard, Inventory, Alerts, POs, Suppliers, Ledger
        └── components/             Layout, modals, drawers, toasts, status pills
```

**Design decisions**

- **Stock is never edited directly.** Quantities only change through movements (Receipt, Issue, Adjustment), so every number on screen can be traced back to its history, just as in a real ERP.
- **Business rules live in one service.** `InventoryService` holds the logic and is unit-tested. Controllers only map HTTP to that logic.
- **Errors use RFC 7807 problem details.** A broken business rule returns a 400 with a readable message (for example "Cannot issue 150 bag: only 95 on hand"), and the UI shows that message.
- **One seed file serves both modes.** `seed-data.json` stores dates as "days ago", so the charts always show recent activity. The API and the browser demo both load it.
- **The API is typed end to end.** C# DTOs match the TypeScript interfaces in `frontend/src/api/types.ts`, and both the HTTP client and the demo store implement the same `Api` interface.

## Run it locally

**Prerequisites:** [.NET 8 SDK](https://dotnet.microsoft.com/download) and [Node.js 20+](https://nodejs.org).

```bash
# 1. API (creates and seeds stockyard.db on first run)
cd backend/Stockyard.Api
dotnet run
# → http://localhost:5080/swagger

# 2. Frontend (in a second terminal)
cd frontend
npm install
npm run dev
# → http://localhost:5173  (Vite proxies /api to the backend)
```

Run the frontend without the backend:

```bash
cd frontend
npm run dev:demo
```

Run the tests:

```bash
cd backend
dotnet test
```

To reset the data, stop the API and delete `backend/Stockyard.Api/stockyard.db`. In demo mode, use **Reset demo data** in the sidebar.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/dashboard` | KPIs, chart series, recent activity |
| GET | `/api/products?search=&category=&lowStock=` | List and filter products |
| POST / PUT / DELETE | `/api/products[/{id}]` | Manage products |
| POST | `/api/products/{id}/adjust` | Receive, issue or count stock |
| GET | `/api/products/{id}/movements` | Product history |
| GET | `/api/movements?type=` | Stock ledger |
| GET | `/api/alerts/low-stock` | Ranked reorder list |
| GET / POST | `/api/purchase-orders` | List and create POs |
| POST | `/api/purchase-orders/generate-reorders` | Draft POs from alerts |
| POST | `/api/purchase-orders/{id}/submit` \| `receive` \| `cancel` | PO lifecycle |
| GET / POST / PUT / DELETE | `/api/suppliers[/{id}]` | Manage suppliers |
| GET | `/api/export/inventory.csv` \| `.xlsx` | Downloads |

Full interactive docs are at `/swagger` when the API is running.

## Switch to SQL Server

Add the `Microsoft.EntityFrameworkCore.SqlServer` package. In `Program.cs`, replace `UseSqlite(...)` with `UseSqlServer(...)`. Then set the connection string:

```json
"ConnectionStrings": { "Default": "Server=localhost;Database=Stockyard;Trusted_Connection=True;TrustServerCertificate=True" }
```

## Deploy

- **Static demo (free):** run `npm run build:demo` in `frontend/`, then host `dist-demo/` on GitHub Pages, Netlify or Vercel.
- **Full stack:** deploy the API to Azure App Service (or Render or Railway) with Azure SQL or the bundled SQLite file. Build the frontend with `VITE_API_URL=https://your-api.example.com`, host it on Vercel or Netlify, and add that site's URL to `Cors:Origins` in `appsettings.json`.

## Roadmap

- Login with roles (warehouse, purchasing, manager) using ASP.NET Core Identity and JWT
- Partial receiving and back-orders
- Multiple yards and stock transfers between sites
- Barcode scanning for issuing material on mobile
- Email the PO PDF to the supplier

---

Built by **Mayur Patel**, Software Developer and IT Support, Calgary AB · [GitHub](https://github.com/Mayurrr1512) · [LinkedIn](https://www.linkedin.com/in/mayur-patel-272036344)
