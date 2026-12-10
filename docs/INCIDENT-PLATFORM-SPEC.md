# Incident Management Platform: Technical Specification and Implementation Plan

## 1. Goals and scope
A web platform where teams report, triage, assign, resolve and reopen incidents. It keeps a full activity history, shows metrics, notifies people and keeps an immutable audit trail.

**In scope (v1):** incident CRUD and tracking, severity levels, assignment, resolve/reopen, activity timeline, dashboard, notifications (in-app and email), audit logs, authentication and role-based authorization.
**Out of scope (v1):** SLA escalation policies, on-call schedules, third-party integrations (PagerDuty, Slack), mobile apps. Their extension points are in section 12.

## 2. Technology stack
| Concern | Choice |
|---|---|
| Runtime | .NET 8 (LTS), ASP.NET Core |
| Architecture | Clean Architecture, modular monolith |
| API | ASP.NET Core Web API (controllers), OpenAPI/Swagger |
| UI | Blazor Web App (Interactive Server) with a chart library (e.g. ApexCharts.Blazor). It could be swapped for a SPA later, because the API is the contract. |
| Data | EF Core 8 with SQL Server (PostgreSQL is a viable alternative) |
| Auth | ASP.NET Core Identity, cookie auth for the UI, JWT bearer for API clients |
| Real-time | SignalR for live notifications and timeline updates |
| Background work | `BackgroundService` plus a transactional outbox (Hangfire is an option later) |
| Email | MailKit behind `IEmailSender` |
| Validation | FluentValidation |
| Mapping/CQRS | MediatR (commands and queries), manual mapping |
| Logging | Serilog with structured logs, OpenTelemetry for traces and metrics |
| Tests | xUnit, FluentAssertions, Testcontainers (SQL Server), WebApplicationFactory, bUnit |
| CI/CD | GitHub Actions, Docker image |

## 3. Solution layout
```
src/
  IncidentHub.Domain/          entities, enums, domain events, rules (no dependencies)
  IncidentHub.Application/     use cases (MediatR), DTOs, validators, interfaces
  IncidentHub.Infrastructure/  EF Core, Identity, email, outbox, audit interceptor
  IncidentHub.Api/             controllers, auth, SignalR hubs, ProblemDetails
  IncidentHub.Web/             Blazor UI (calls Application layer or API)
tests/
  Domain.Tests / Application.Tests / Api.IntegrationTests / Web.Tests
```
Dependencies point inward: Web and Api depend on Application, which depends on Domain. Infrastructure implements the Application interfaces.

## 4. Domain model

### Entities
- **Incident**: `Id (Guid)`, `Number` (human-readable sequence, e.g. INC-1042), `Title` (200), `Description`, `Severity`, `Status`, `Category`, `ReportedById`, `AssigneeId?`, `CreatedAt`, `UpdatedAt`, `AcknowledgedAt?`, `ResolvedAt?`, `ResolutionSummary?`, `ReopenCount`, `RowVersion` (concurrency token).
- **IncidentActivity** (timeline): `Id`, `IncidentId`, `Type`, `ActorId`, `Timestamp`, `Message`, `DataJson` (old/new values), `IsInternal`.
- **Comment**: `Id`, `IncidentId`, `AuthorId`, `Body`, `CreatedAt` (also written to the timeline).
- **Notification**: `Id`, `UserId`, `Type`, `IncidentId`, `Title`, `Body`, `IsRead`, `CreatedAt`, `ReadAt?`.
- **NotificationPreference**: `UserId`, `Type`, `InApp`, `Email`.
- **AuditLog** (append-only): `Id`, `Timestamp`, `ActorId?`, `ActorName`, `Action`, `EntityType`, `EntityId`, `OldValuesJson`, `NewValuesJson`, `IpAddress`, `CorrelationId`.
- **OutboxMessage**: `Id`, `Type`, `Payload`, `OccurredAt`, `ProcessedAt?`, `Attempts`, `Error?`.
- **ApplicationUser** (Identity): `DisplayName`, `IsActive`. **Roles:** `Reporter`, `Responder`, `Manager`, `Admin`.

### Enums
- **Severity**: `Sev1_Critical`, `Sev2_High`, `Sev3_Medium`, `Sev4_Low`. Targets for the dashboard are Sev1 acknowledged in 15 min and resolved in 4 h, Sev2 30 min and 8 h, Sev3 4 h and 3 d, Sev4 1 d and 7 d. These are configurable in `appsettings`.
- **Status**: `Open`, `Acknowledged`, `InProgress`, `Resolved`, `Closed`.
- **ActivityType**: `Created`, `SeverityChanged`, `Assigned`, `Unassigned`, `StatusChanged`, `Commented`, `Resolved`, `Reopened`, `FieldEdited`.

### State machine (enforced in the `Incident` aggregate)
```
Open -> Acknowledged -> InProgress -> Resolved -> Closed
  ^___________________________|  (Reopen: Resolved/Closed -> Open)
```
- Invalid transitions throw `DomainException` and the API returns 409 or 422.
- Resolve requires a `ResolutionSummary`. Reopen requires a reason, increments `ReopenCount`, clears `ResolvedAt` and keeps the assignee.
- Assigning an `Open` incident moves it to `Acknowledged`. The assignee must be an active user in the Responder, Manager or Admin role.
- Resolved incidents are auto-closed after N days (default 7) by a background job.
- Domain methods raise **domain events** (`IncidentCreated`, `IncidentAssigned`, `SeverityChanged`, `IncidentResolved`, `IncidentReopened`, `CommentAdded`). Handlers write timeline entries and create outbox messages for notifications.

## 5. Authorization
| Action | Reporter | Responder | Manager | Admin |
|---|---|---|---|---|
| Create incident | ✔ | ✔ | ✔ | ✔ |
| View incidents | own only | all | all | all |
| Comment | own | all | all | all |
| Change severity | ✘ | ✔ | ✔ | ✔ |
| Assign / reassign | ✘ | self-assign | ✔ | ✔ |
| Resolve | ✘ | ✔ (assigned) | ✔ | ✔ |
| Reopen | ✔ (own) | ✔ | ✔ | ✔ |
| Dashboard | ✘ | team view | ✔ | ✔ |
| Audit logs | ✘ | ✘ | read | read and export |
| User/role admin | ✘ | ✘ | ✘ | ✔ |

Implemented with policy-based authorization and resource-based handlers (e.g. `IncidentOwnerOrResponder`). Reporter row-level filtering lives in the query layer, not the UI.

## 6. Features in detail

### 6.1 Incident creation and tracking
- Form fields: title, description, severity, category, optional initial assignee (Manager and above).
- List view with server-side paging, sorting and filters (status, severity, assignee, category, date range, free-text search on title, description and number). Saved filter presets such as "My open incidents" and "Unassigned".
- Detail view with header (status, severity badge, assignee), description, timeline and comments, and an action bar (assign, change severity, resolve, reopen).
- Optimistic concurrency via `RowVersion`: on conflict, return 409 and the UI asks the user to reload.

### 6.2 Severity levels
Severity is set at creation and can be changed by Responders and above, with a mandatory reason when it is raised or lowered. Each change creates a timeline entry and a notification. A Sev1 or Sev2 creation notifies all on-duty Responders and Managers.

### 6.3 Assignment
Assign, reassign and unassign endpoints. The assignee and the previous assignee are both notified. A "Take it" action lets Responders self-assign.

### 6.4 Resolve and reopen
Resolve takes a summary and root cause (optional). Reopen takes a reason. Both are transactional and write a timeline entry, an audit entry and notifications. Time to resolve is `ResolvedAt - CreatedAt`. After a reopen it is measured to the most recent resolve.

### 6.5 Activity timeline
Chronological feed on each incident, built from `IncidentActivity`. It shows the actor, the human-readable message and the old and new values for changes. Comments are interleaved with system events. New entries stream in live over SignalR (`IncidentHub` group per incident). The timeline is business-facing and editable only by adding comments. It is separate from the audit log.

### 6.6 Dashboard
Metrics, with a date-range selector (7, 30 or 90 days, or custom):
- Open incidents by severity (donut chart) and by status
- Incidents created and resolved per day (line chart)
- MTTA (mean time to acknowledge) and MTTR (mean time to resolve), overall and per severity
- SLA compliance % per severity
- Unassigned count and oldest open incident
- Reopen rate (`reopened / resolved`)
- Workload per assignee (bar chart)
- "Needs attention" list: Sev1 and Sev2 open, unassigned, or past SLA

Queries are read-only projections with `AsNoTracking`, and results are cached for 30 s with `IMemoryCache` and invalidated on write events. Plan for indexed aggregate queries first and add a summary table only if profiling requires it.

### 6.7 Notification system
- **Channels:** in-app (persisted and pushed with SignalR, with a bell icon, unread count and mark-as-read) and email.
- **Triggers:** assigned to you, severity changed on your incident, new comment, resolved or reopened (to reporter and assignee), new Sev1 or Sev2 (to responders and managers), SLA breach warning.
- **Delivery:** domain event handler writes `Notification` rows and an `OutboxMessage` in the same transaction as the business change. An `OutboxProcessor` background service sends emails and SignalR pushes, with retry (exponential backoff, max 5 attempts) and a dead-letter state. This guarantees no lost or phantom notifications.
- Users configure per-type channel preferences. Actors are never notified of their own actions.

### 6.8 Audit logs
- Captured automatically by an EF Core `SaveChangesInterceptor` that records create, update and delete of audited entities (incidents, assignments, users, roles, preferences) with before and after values. Sensitive fields are excluded or masked.
- Explicit audit events for auth (login, failed login, logout), role changes and audit exports.
- Append-only. The application DB user has `INSERT` and `SELECT` only on `AuditLogs`, and a `DENY UPDATE, DELETE` guard backs this up. An optional hash chain (`PrevHash`, `Hash`) allows tamper detection.
- UI for Managers and Admins: filter by actor, entity, action and date range, with CSV export. Retention is configurable (default 2 years).

## 7. Database
- Tables: `Incidents`, `IncidentActivities`, `Comments`, `Notifications`, `NotificationPreferences`, `AuditLogs`, `OutboxMessages`, Identity tables, `IncidentNumberSequence` (a SQL sequence).
- Indexes: `Incidents(Status, Severity)`, `Incidents(AssigneeId, Status)`, `Incidents(CreatedAt)`, `Incidents(Number) UNIQUE`, `IncidentActivities(IncidentId, Timestamp)`, `Notifications(UserId, IsRead, CreatedAt)`, `AuditLogs(EntityType, EntityId)`, `AuditLogs(Timestamp)`, `OutboxMessages(ProcessedAt) WHERE ProcessedAt IS NULL`.
- Full-text index on `Incidents(Title, Description)` (or `LIKE` in v1).
- All timestamps are UTC (`DateTimeOffset`). The UI converts to the user's time zone.
- Migrations are applied by a deployment step, not at app start in production.

## 8. REST API (v1, `/api/v1`)
| Method | Route | Description |
|---|---|---|
| POST | `/incidents` | Create |
| GET | `/incidents` | List with filters, paging and sort |
| GET | `/incidents/{id}` | Detail |
| PATCH | `/incidents/{id}` | Edit title, description, category |
| PUT | `/incidents/{id}/severity` | Change severity (reason) |
| PUT | `/incidents/{id}/assignee` | Assign or reassign; `DELETE` unassigns |
| POST | `/incidents/{id}/acknowledge` | Acknowledge |
| POST | `/incidents/{id}/resolve` | Resolve (summary) |
| POST | `/incidents/{id}/reopen` | Reopen (reason) |
| GET | `/incidents/{id}/timeline` | Activity feed |
| POST | `/incidents/{id}/comments` | Add comment |
| GET | `/dashboard/summary` | Metrics for a date range |
| GET | `/notifications` | List own; `POST /notifications/{id}/read`, `POST /notifications/read-all` |
| GET/PUT | `/notifications/preferences` | Preferences |
| GET | `/audit-logs` | Query; `GET /audit-logs/export` for CSV |
| GET | `/users?role=Responder` | Assignee lookup |
| POST | `/auth/login`, `/auth/token` | Cookie and JWT sign-in |

Conventions: RFC 7807 `ProblemDetails` errors, `ETag` and `If-Match` for concurrency, 400 validation, 401, 403, 404, 409 conflict, 422 invalid transition. SignalR hub at `/hubs/incidents` for `NotificationReceived` and `TimelineUpdated`.

## 9. Non-functional requirements
- **Security:** OWASP Top 10 baseline. Passwords via Identity (PBKDF2, lockout, optional MFA). Anti-forgery on the UI, HTTPS and HSTS, secure cookies, strict CORS, rate limiting on auth endpoints, output encoding (Blazor default), HTML sanitization for comments, parameterized queries via EF, secrets in user-secrets, environment variables or a vault, security headers (CSP).
- **Performance:** list and detail p95 < 300 ms at 100k incidents. Dashboard p95 < 1 s.
- **Reliability:** health checks (`/health/live`, `/health/ready`), the outbox for at-least-once delivery, and idempotent handlers.
- **Observability:** Serilog with correlation ID, OpenTelemetry traces, and metrics for incidents created, MTTR and outbox lag.
- **Accessibility:** WCAG 2.1 AA, with severity shown by label as well as colour.
- **Testing target:** 80%+ coverage on Domain and Application.

## 10. Testing strategy
- **Domain unit tests:** every state transition, valid and invalid, and the severity and assignment rules.
- **Application tests:** handlers with in-memory fakes. Authorization and validation cases.
- **Integration tests:** API through `WebApplicationFactory` and Testcontainers SQL Server. They cover the full create, assign, resolve and reopen flow, concurrency conflict, 403 for Reporters on others' incidents, and audit and timeline rows written in the same transaction.
- **Outbox tests:** retry, dead-letter and idempotency.
- **UI tests:** bUnit for components (timeline, severity badge, notification bell). Optional Playwright smoke test.
- **Dashboard tests:** seeded data with known MTTA, MTTR and SLA values.

## 11. Implementation plan

| Phase | Deliverables | Exit criteria |
|---|---|---|
| **0. Foundation** (2-3 d) | Solution structure, CI, Docker Compose with SQL Server, Serilog, health checks, EF Core base, Identity with roles and seed users | CI green, app boots, login works |
| **1. Incident core** (4-5 d) | Incident aggregate and state machine, create/list/detail API, validation, list and detail UI, severity, concurrency | Create and track incidents end to end; domain tests pass |
| **2. Assignment and lifecycle** (3-4 d) | Assign/unassign/self-assign, acknowledge, resolve, reopen, auto-close job, authorization policies | Full lifecycle works with role checks |
| **3. Timeline and comments** (2-3 d) | `IncidentActivity` via domain event handlers, comments, timeline UI, SignalR live updates | Every change appears on the timeline in order |
| **4. Audit logs** (2-3 d) | EF interceptor, auth events, audit UI with filters and CSV export, DB permission script, optional hash chain | Every write is audited; no update or delete path |
| **5. Notifications** (3-4 d) | Outbox and processor, in-app notifications with the SignalR bell, email sender, preferences, retry and dead-letter | Assignment, resolve and reopen notify the right users exactly once |
| **6. Dashboard** (3-4 d) | Metric queries, SLA config, charts, date filter, caching | Metrics match seeded test data |
| **7. Hardening and release** (3-4 d) | Security review, rate limiting, performance tests with 100k seeded rows, accessibility pass, docs, deployment pipeline | NFR targets met, release candidate tagged |

Total is roughly 4-5 weeks for one developer, or 2-3 weeks for two. Phases 4 and 5 can run in parallel after phase 2.

**Risks and mitigations**
- *Dashboard slowness at scale:* add indexes first, then a nightly or incremental summary table.
- *Notification duplication:* outbox plus idempotency keys (`IncidentId + EventId + UserId`).
- *Audit volume:* partition by month and archive after the retention period.
- *Scope creep (SLA escalation, integrations):* deferred to the extension points below.

## 12. Future extension points
Webhooks and Slack/Teams channels (add an `INotificationChannel` implementation), on-call schedules and escalation (a new module that consumes `IncidentCreated` and SLA events), attachments (blob storage), post-incident reviews, multi-tenancy (a `TenantId` global query filter), and a public status page.

## 13. Definition of done (v1)
All features in section 1 are working behind the role rules in section 5. Automated tests pass in CI. Every state change leaves a timeline entry, an audit record and the correct notifications. The dashboard figures match the test fixtures. A security review has no open high findings.
