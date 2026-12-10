using IncidentHub.Domain;
using IncidentHub.Web.Data;
using IncidentHub.Web.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace IncidentHub.Tests;

public class ServiceTests : IDisposable
{
    private readonly SqliteConnection conn = new("Data Source=:memory:");
    private readonly AppDbContext db;
    private DateTime clock = new(2025, 1, 1, 9, 0, 0, DateTimeKind.Utc);
    private readonly IncidentService svc;
    private readonly Actor rep = new("rep", "rep", new[] { Roles.Reporter });
    private readonly Actor other = new("other", "other", new[] { Roles.Reporter });
    private readonly Actor resp = new("resp", "resp", new[] { Roles.Responder });
    private readonly Actor mgr = new("mgr", "mgr", new[] { Roles.Manager });

    public ServiceTests()
    {
        conn.Open();
        db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conn).Options, new HttpContextAccessor());
        db.Database.EnsureCreated();
        foreach (var (id, role) in new[] { ("resp", Roles.Responder), ("mgr", Roles.Manager), ("rep", Roles.Reporter) })
        {
            db.Users.Add(new AppUser { Id = id, UserName = id, DisplayName = id });
            var r = new Microsoft.AspNetCore.Identity.IdentityRole(role) { Id = role };
            if (!db.Roles.Local.Any(x => x.Id == role)) db.Roles.Add(r);
            db.UserRoles.Add(new Microsoft.AspNetCore.Identity.IdentityUserRole<string> { UserId = id, RoleId = role });
        }
        db.SaveChanges();
        svc = new IncidentService(db, () => clock);
    }

    public void Dispose() { db.Dispose(); conn.Dispose(); }

    [Fact]
    public async Task Reporter_only_sees_own_incidents_and_cannot_open_others()
    {
        var i = await svc.CreateAsync(rep, "mine", "", "", Severity.Sev3Medium);
        Assert.Single(await svc.ListAsync(rep, new IncidentFilter(null, null, null, null)));
        Assert.Empty(await svc.ListAsync(other, new IncidentFilter(null, null, null, null)));
        await Assert.ThrowsAsync<ForbiddenException>(() => svc.GetAsync(other, i.Id));
    }

    [Fact]
    public async Task Reporter_cannot_assign_or_resolve()
    {
        var i = await svc.CreateAsync(rep, "t", "", "", Severity.Sev3Medium);
        await Assert.ThrowsAsync<ForbiddenException>(() => svc.AssignAsync(rep, i.Id, "resp"));
        await Assert.ThrowsAsync<ForbiddenException>(() => svc.ResolveAsync(rep, i.Id, "x"));
    }

    [Fact]
    public async Task Responder_can_only_self_assign()
    {
        var i = await svc.CreateAsync(rep, "t", "", "", Severity.Sev3Medium);
        await Assert.ThrowsAsync<ForbiddenException>(() => svc.AssignAsync(resp, i.Id, "mgr"));
        await svc.AssignAsync(resp, i.Id, "resp");
    }

    [Fact]
    public async Task Full_lifecycle_writes_timeline_audit_and_notifications()
    {
        var i = await svc.CreateAsync(rep, "Outage", "", "", Severity.Sev1Critical);
        // Sev1 creation notifies responder and manager, not the reporter.
        Assert.Equal(2, db.Notifications.Count(n => n.Title.StartsWith("New Sev1")));

        clock = clock.AddMinutes(5);
        await svc.AssignAsync(mgr, i.Id, "resp");
        Assert.Contains(db.Notifications, n => n.UserId == "resp" && n.Title == "Incident assigned");

        clock = clock.AddHours(2);
        await svc.ResolveAsync(resp, i.Id, "rolled back");
        Assert.Contains(db.Notifications, n => n.UserId == "rep" && n.Title == "Incident resolved");

        await svc.ReopenAsync(rep, i.Id, "still broken");
        var loaded = await svc.GetAsync(mgr, i.Id);
        Assert.Equal(IncidentStatus.Open, loaded!.Status);
        Assert.Equal(1, loaded.ReopenCount);
        Assert.Contains(loaded.Activities, a => a.Type == ActivityType.Reopened);

        var audits = db.AuditLogs.Where(a => a.EntityId == i.Id.ToString()).ToList();
        Assert.Equal("Added", audits.First().Action);
        Assert.True(audits.Count >= 4);
        Assert.Contains(audits, a => a.NewValues!.Contains("Resolved"));
    }

    [Fact]
    public async Task Dashboard_computes_mtta_mttr_and_sla()
    {
        var i = await svc.CreateAsync(rep, "a", "", "", Severity.Sev1Critical);
        clock = clock.AddMinutes(10);
        await svc.AssignAsync(mgr, i.Id, "resp");
        clock = clock.AddHours(2);
        await svc.ResolveAsync(resp, i.Id, "fixed");

        var data = await new DashboardService(db, () => clock).GetAsync(7);
        var s1 = data.BySeverity.Single(s => s.Severity == Severity.Sev1Critical);
        Assert.Equal(10, s1.MttaMinutes!.Value, 1);
        Assert.Equal(130, s1.MttrMinutes!.Value, 1);
        Assert.Equal(100, s1.SlaCompliancePct!.Value);
        Assert.Equal(0, data.TotalOpen);
    }

    [Fact]
    public async Task Concurrent_edit_is_detected()
    {
        var i = await svc.CreateAsync(rep, "t", "", "", Severity.Sev3Medium);
        using var db2 = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conn).Options, new HttpContextAccessor());
        var stale = await db2.Incidents.FirstAsync(x => x.Id == i.Id);
        await svc.AcknowledgeAsync(mgr, i.Id);
        stale.AddComment("late", "x", clock);
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }
}
