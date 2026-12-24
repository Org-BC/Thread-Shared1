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

Not yet: email delivery, SignalR live updates, outbox, JWT API, EF migrations (uses `EnsureCreated`), audit CSV export, notification preferences, auto-close job.

## Task API (Task Management Application)
- `GET|POST /api/tasks`, `GET|PUT|DELETE /api/tasks/{id}`. Sign in first with `POST /api/auth/login` (`userName`, `password`); then `GET /api/auth/me` and `POST /api/auth/logout`. Cookie auth, same as the web app.
- Every create and update is validated and normalized by the Java task processor (`Code-Studio-Cloud-Agent-Testing-1/task-processor`). Its address is `TaskProcessing:BaseUrl` (default `http://127.0.0.1:8081/`).
- Errors use the shared envelope `{ "error": { "code", "message", "details" } }` (see `@taskapp/shared`). Unauthenticated `/api` calls get `401` instead of a redirect.
- Tasks live in the same SQLite database (`Tasks` table, created by `EnsureCreated`; an existing database file is not migrated).
