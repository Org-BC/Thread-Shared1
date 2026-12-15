# Inventory UI

React 18 + TypeScript + Vite table for the Inventory Stock Tracker: inline editing (name, quantity, reorder level, unit price), add/delete, search, sort, low-stock highlighting and CSV export. It is self-contained and talks to the Inventory API (repository `Thread-Shared2`) over HTTP only.

## Prerequisites

Node.js 20 or newer and npm.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on port 5173 (fixed: the API allows only this origin) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the build |
| `npm test` | Run the Vitest tests |

## Configuration

`VITE_API_BASE_URL` — address of the API. `.env.development` sets `http://localhost:3002`.

## Running with the API

1. In the API repository: `npm install && npm run dev` (port 3002).
2. Here: `npm install && npm run dev`, then open `http://localhost:5173`.

## API contract used

| Call | Purpose |
|---|---|
| `GET /api/items` | List items |
| `POST /api/items` | Add `{ sku, name, category, quantity, reorderLevel, unitPrice }`; `409` on duplicate SKU |
| `PATCH /api/items/:id` | Edit one or more of `name, quantity, reorderLevel, unitPrice` |
| `DELETE /api/items/:id` | Delete; `204` |

Item: `{ id, sku, name, category, quantity, reorderLevel, unitPrice, status, lastUpdated }`. `status` (`In Stock`, `Low Stock`, `Out of Stock`) is computed by the API. Errors are `{ "error": "message" }`.

CSV export downloads `inventory-YYYY-MM-DD.csv` with the rows currently shown (search and sort applied); values starting with `= + - @` are prefixed with `'` to avoid spreadsheet formulas.
