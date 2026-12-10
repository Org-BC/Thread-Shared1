using IncidentHub.Domain;
using IncidentHub.Web.Data;
using Microsoft.EntityFrameworkCore;

namespace IncidentHub.Web.Services;

public record Actor(string Id, string Name, IReadOnlyCollection<string> Roles)
{
    public bool IsStaff => Roles.Any(r => r is Domain.Roles.Responder or Domain.Roles.Manager or Domain.Roles.Admin);
    public bool IsLead => Roles.Any(r => r is Domain.Roles.Manager or Domain.Roles.Admin);
}

public class ForbiddenException(string message) : Exception(message);

public record IncidentFilter(IncidentStatus? Status, Severity? Severity, string? AssigneeId, string? Search, bool Unassigned = false, bool OpenOnly = false);

public class IncidentService(AppDbContext db, Func<DateTime>? clock = null)
{
    private readonly Func<DateTime> now = clock ?? (() => DateTime.UtcNow);

    public async Task<List<Incident>> ListAsync(Actor actor, IncidentFilter f)
    {
        var q = db.Incidents.AsNoTracking().AsQueryable();
        if (!actor.IsStaff) q = q.Where(i => i.ReportedById == actor.Id);
        if (f.Status is { } s) q = q.Where(i => i.Status == s);
        if (f.Severity is { } sv) q = q.Where(i => i.Severity == sv);
        if (!string.IsNullOrEmpty(f.AssigneeId)) q = q.Where(i => i.AssigneeId == f.AssigneeId);
        if (f.Unassigned) q = q.Where(i => i.AssigneeId == null);
        if (f.OpenOnly) q = q.Where(i => i.Status != IncidentStatus.Resolved && i.Status != IncidentStatus.Closed);
        if (!string.IsNullOrWhiteSpace(f.Search))
        {
            var t = f.Search.Trim();
            q = q.Where(i => i.Title.Contains(t) || i.Description.Contains(t));
        }
        return await q.OrderBy(i => i.Severity).ThenByDescending(i => i.CreatedAt).Take(200).ToListAsync();
    }

    public async Task<Incident?> GetAsync(Actor actor, int id)
    {
        var i = await db.Incidents.Include(x => x.Activities).FirstOrDefaultAsync(x => x.Id == id);
        if (i is null) return null;
        if (!actor.IsStaff && i.ReportedById != actor.Id) throw new ForbiddenException("You cannot view this incident.");
        return i;
    }

    public async Task<Incident> CreateAsync(Actor actor, string title, string description, string category, Severity severity)
    {
        var i = Incident.Create(title, description, category, severity, actor.Id, now());
        db.Incidents.Add(i);
        await db.SaveChangesAsync();
        if (severity <= Severity.Sev2High)
            await NotifyRoleAsync(i, actor, $"New {severity} incident", i.Title, Domain.Roles.Responder, Domain.Roles.Manager);
        return i;
    }

    public Task ChangeSeverityAsync(Actor actor, int id, Severity sev, string reason) =>
        Mutate(actor, id, Domain.Roles.Staff, async i =>
        {
            i.ChangeSeverity(sev, reason, actor.Id, now());
            await NotifyUsersAsync(i, actor, "Severity changed", $"{i.Number} is now {sev}.");
        });

    public Task AssignAsync(Actor actor, int id, string assigneeId) =>
        Mutate(actor, id, Domain.Roles.Staff, async i =>
        {
            if (!actor.IsLead && assigneeId != actor.Id) throw new ForbiddenException("Responders can only assign incidents to themselves.");
            var target = await db.Users.FirstOrDefaultAsync(u => u.Id == assigneeId) ?? throw new DomainException("Assignee not found.");
            var roles = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == assigneeId select r.Name).ToListAsync();
            if (!roles.Any(r => r is Domain.Roles.Responder or Domain.Roles.Manager or Domain.Roles.Admin)) throw new DomainException("Assignee must be a responder.");
            i.Assign(assigneeId, actor.Id, now());
            await NotifyUsersAsync(i, actor, "Incident assigned", $"{i.Number} was assigned to {target.DisplayName}.", extra: assigneeId);
        });

    public Task UnassignAsync(Actor actor, int id) => Mutate(actor, id, Domain.Roles.Leads, i => { i.Unassign(actor.Id, now()); return Task.CompletedTask; });

    public Task AcknowledgeAsync(Actor actor, int id) => Mutate(actor, id, Domain.Roles.Staff, i => { i.Acknowledge(actor.Id, now()); return Task.CompletedTask; });

    public Task StartWorkAsync(Actor actor, int id) => Mutate(actor, id, Domain.Roles.Staff, i => { i.StartWork(actor.Id, now()); return Task.CompletedTask; });

    public Task ResolveAsync(Actor actor, int id, string summary) =>
        Mutate(actor, id, Domain.Roles.Staff, async i =>
        {
            if (!actor.IsLead && i.AssigneeId != actor.Id) throw new ForbiddenException("Only the assignee or a manager can resolve.");
            i.Resolve(summary, actor.Id, now());
            await NotifyUsersAsync(i, actor, "Incident resolved", $"{i.Number} was resolved.");
        });

    public Task CloseAsync(Actor actor, int id) => Mutate(actor, id, Domain.Roles.Leads, i => { i.Close(actor.Id, now()); return Task.CompletedTask; });

    public Task ReopenAsync(Actor actor, int id, string reason) =>
        Mutate(actor, id, null, async i =>
        {
            if (!actor.IsStaff && i.ReportedById != actor.Id) throw new ForbiddenException("You cannot reopen this incident.");
            i.Reopen(reason, actor.Id, now());
            await NotifyUsersAsync(i, actor, "Incident reopened", $"{i.Number} was reopened.");
        });

    public Task CommentAsync(Actor actor, int id, string body) =>
        Mutate(actor, id, null, async i =>
        {
            i.AddComment(body, actor.Id, now());
            await NotifyUsersAsync(i, actor, "New comment", $"{actor.Name} commented on {i.Number}.");
        });

    private async Task Mutate(Actor actor, int id, string? allowedRoles, Func<Incident, Task> action)
    {
        var i = await GetAsync(actor, id) ?? throw new DomainException("Incident not found.");
        if (allowedRoles is not null && !allowedRoles.Split(',').Any(actor.Roles.Contains)) throw new ForbiddenException("You do not have permission for this action.");
        await action(i);
        await db.SaveChangesAsync();
    }

    // Notifies the reporter, the assignee and any extra user, never the actor.
    private Task NotifyUsersAsync(Incident i, Actor actor, string title, string body, string? extra = null)
    {
        foreach (var uid in new[] { i.ReportedById, i.AssigneeId, extra }.Where(u => u != null).Distinct().Where(u => u != actor.Id))
            db.Notifications.Add(new Notification { UserId = uid!, IncidentId = i.Id, Title = title, Body = body, CreatedAt = now() });
        return Task.CompletedTask;
    }

    private async Task NotifyRoleAsync(Incident i, Actor actor, string title, string body, params string[] roles)
    {
        var ids = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where roles.Contains(r.Name!) select ur.UserId).Distinct().ToListAsync();
        foreach (var uid in ids.Where(u => u != actor.Id))
            db.Notifications.Add(new Notification { UserId = uid, IncidentId = i.Id, Title = title, Body = body, CreatedAt = now() });
        await db.SaveChangesAsync();
    }
}
