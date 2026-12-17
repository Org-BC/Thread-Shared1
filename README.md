# Inventory Stock Tracker UI

React 18 + TypeScript + Vite table UI at the repository root: inline editing, add, single and multi-row delete, search, sort, low-stock filter and CSV export of visible rows. It talks to the separate inventory REST API (Thread-Shared2); there is no build-time dependency on it.

Setup and run (Node 20+):
```
npm install
cp .env.example .env   # optional: only needed to change the API URL
npm run dev            # http://localhost:5173
npm test               # Vitest + React Testing Library, API client mocked (no API needed)
npm run build          # tsc --noEmit + vite build
```
`VITE_API_BASE_URL` sets the API URL (default `http://localhost:3002`; see `.env.example`). Start the API from Thread-Shared2 first (it allows CORS from `http://localhost:5173`).

Features: double-click or press Enter on Name, Quantity, Reorder Level or Unit Price to edit (Enter saves, Esc cancels); add item form; Delete and multi-select "Delete selected" with a confirmation dialog (Esc closes it and returns focus); search by name or SKU; sortable columns; "Low stock only" filter; "Showing X of Y"; "Export CSV" of the visible rows (cells starting with `=`, `+`, `-` or `@` get a leading `'`).

Code: `src/api/client.ts` (API client), `src/components/`, `src/utils/` (validation, sort/filter, CSV).

---

# IncidentHub

Incident management platform on ASP.NET Core 8 (MVC + Identity + EF Core). See [docs/INCIDENT-PLATFORM-SPEC.md](docs/INCIDENT-PLATFORM-SPEC.md).

- `src/IncidentHub.Domain`: Incident aggregate and state machine (no dependencies)
- `src/IncidentHub.Web`: web app, services (incidents, dashboard), EF Core context with automatic audit logging
- `tests/IncidentHub.Tests`: domain and service tests

Run: `dotnet run --project src/IncidentHub.Web`. In Development it seeds users `admin`, `manager`, `responder`, `responder2` and `reporter`, all with password `Passw0rd!demo`. Never enable seeding in production. Test: `dotnet test`.
Config: `ConnectionStrings:Default` (SQLite by default; swap the provider in `Program.cs` for SQL Server).

## Syncfusion UI
Uses `Syncfusion.EJ2.AspNet.Core` 35.2.17 (scripts and fluent2 theme from the Syncfusion CDN, same version as the package):
- Grid with paging, sorting, Excel filters, search and Excel export for incidents; also CSV export for the audit log
- Charts (column, bar) and Accumulation Chart (doughnut) on the dashboard
- Timeline for the incident activity history
- Toast for success and error messages

Set a license key with `dotnet user-secrets set Syncfusion:LicenseKey <key>` or env var `Syncfusion__LicenseKey`. Without one Syncfusion shows a trial banner.

## Implemented vs spec
Done: create/track/search, severity with reason, assignment, acknowledge/start/resolve/close/reopen, timeline and comments, dashboard (MTTA, MTTR, SLA, reopen rate, workload, needs attention), in-app notifications, audit log (incident changes and logins), role-based access, optimistic concurrency.

Not yet: email delivery, SignalR live updates, outbox, REST/JWT API, EF migrations (uses `EnsureCreated`), audit CSV export, notification preferences, auto-close job.
