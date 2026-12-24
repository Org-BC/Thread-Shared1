# Explanation

This file explains how the IncidentHub code is tested and why the tests are split the way they are.

## Test section

The test project is `tests/IncidentHub.Tests`. It uses xUnit (`[Fact]`). Run all tests from the repository root:

```bash
dotnet test
```

The tests fall into two groups.

### Domain tests (`IncidentTests.cs`)

These tests cover the `Incident` aggregate in `src/IncidentHub.Domain`. They do not touch a database or the web app, so they run fast and fail only when the state rules change.

- `Create_starts_open_with_timeline_entry`: a new incident is open and has one timeline entry.
- `Create_requires_title`: an empty title is rejected.
- `Assign_acknowledges_open_incident`: assigning an open incident moves it to acknowledged.
- `Severity_change_requires_reason_and_is_logged`: a severity change needs a reason and leaves a log entry.
- `Resolve_requires_summary_then_reopen_requires_reason_and_counts`: resolving needs a summary, and reopening needs a reason. Each reopen increases the reopen count.
- `Cannot_reopen_open_or_resolve_twice`: the state machine blocks repeated or invalid transitions.
- `Closed_incident_cannot_be_modified_until_reopened`: a closed incident is read-only until someone reopens it.
- `Close_only_from_resolved`: only a resolved incident can be closed.

### Service tests (`ServiceTests.cs`)

These tests cover `IncidentService` and `DashboardService` in `src/IncidentHub.Web`. They use an in-memory SQLite database that the test creates and disposes for each test. The tests check permissions, the full incident lifecycle, the dashboard numbers, and concurrency.

- `Reporter_only_sees_own_incidents_and_cannot_open_others`: a reporter sees only the incidents they created.
- `Reporter_cannot_assign_or_resolve`: a reporter cannot run responder actions.
- `Responder_can_only_self_assign`: a responder can assign an incident to themselves, but not to someone else.
- `Full_lifecycle_writes_timeline_audit_and_notifications`: one incident goes through every step. The test then checks the timeline, the audit log and the notifications.
- `Dashboard_computes_mtta_mttr_and_sla`: the dashboard calculates mean time to acknowledge (MTTA), mean time to resolve (MTTR) and SLA results from known timestamps.
- `Concurrent_edit_is_detected`: two edits made from the same version cause a conflict. This checks the optimistic concurrency rule.

## Why the tests are split

Domain rules live in the domain project, so they can be tested without the web app or the database. Service tests check the parts that need the database, such as permissions and audit logging. Keeping the two groups apart means a failing domain test points to a rule change, and a failing service test points to the wiring.

## Adding a test

1. Put a domain rule test in `IncidentTests.cs`, and a service or permission test in `ServiceTests.cs`.
2. Name the test after the behaviour, for example `Action_does_what_when_condition`.
3. Run `dotnet test` and confirm that all tests pass before you open a pull request.
