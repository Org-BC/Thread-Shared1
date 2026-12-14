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

## URL Shortener API

A Node.js + TypeScript (Express, Zod) URL shortener at the repository root. Data is held in memory and resets on restart. API contract: [docs/openapi.yaml](docs/openapi.yaml).

### Setup and run

```bash
npm install
npm run dev      # development (watch)
npm run build && npm start
npm test         # Vitest + supertest
npm run typecheck
```

### Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3004` | Listening port |
| `BASE_URL` | `http://localhost:3004` | Base of generated `shortUrl`; its host cannot be shortened |
| `BLOCKED_HOSTS` | (none) | Comma-separated extra blocked hosts (subdomains included) |
| `TRUST_PROXY` | unset | When set, the client IP is taken from `X-Forwarded-For` |

Limits per client IP: 10 `POST /api/links` and 120 other requests per 60 seconds (429 with `Retry-After`). Localhost, private/link-local IPs, `.local`/`.internal` names and well-known shortener hosts are rejected with 422 `url_blocked`.

### Endpoints

```bash
# Create (alias and expiresAt optional) -> 201
curl -X POST localhost:3004/api/links -H 'Content-Type: application/json' \
  -d '{"longUrl":"https://example.com/long","alias":"promo-1","expiresAt":"2030-01-01T00:00:00Z"}'
# Redirect -> 302 (410 if expired, 404 if unknown)
curl -i localhost:3004/promo-1
# Statistics -> 200
curl localhost:3004/api/links/promo-1/stats
# Delete -> 204
curl -X DELETE localhost:3004/api/links/promo-1
# Health -> 200
curl localhost:3004/health
```

Errors are JSON: `{"error":{"code":"...","message":"...","details":[...]}}`.
