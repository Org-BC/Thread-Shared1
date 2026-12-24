using System.Text.Json;
using IncidentHub.Domain;
using IncidentHub.Web.TaskManagement;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace IncidentHub.Web.Data;

public class AppUser : IdentityUser
{
    public string DisplayName { get; set; } = "";
}

public class AppDbContext(DbContextOptions<AppDbContext> options, IHttpContextAccessor http) : IdentityDbContext<AppUser>(options)
{
    public DbSet<Incident> Incidents => Set<Incident>();
    public DbSet<IncidentActivity> Activities => Set<IncidentActivity>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);
        b.Entity<TaskItem>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.HasIndex(x => x.Status);
        });
        b.Entity<Incident>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.HasMany(x => x.Activities).WithOne().HasForeignKey(a => a.IncidentId).OnDelete(DeleteBehavior.Cascade);
            e.Navigation(x => x.Activities).UsePropertyAccessMode(PropertyAccessMode.Field);
            e.Ignore(x => x.Number);
            e.HasIndex(x => new { x.Status, x.Severity });
            e.HasIndex(x => x.AssigneeId);
        });
        b.Entity<Notification>().HasIndex(x => new { x.UserId, x.IsRead });
        b.Entity<AuditLog>().HasIndex(x => new { x.EntityType, x.EntityId });
    }

    public override async Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        var user = http.HttpContext?.User;
        var actorId = user?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "system";
        var actorName = user?.Identity?.Name ?? "system";
        var pending = new List<(EntityEntry Entry, string Action, string? Old, string? New)>();

        ChangeTracker.DetectChanges();
        // A new timeline entry always counts as a change to its incident, so the concurrency check runs.
        foreach (var a in ChangeTracker.Entries<IncidentActivity>().Where(a => a.State == EntityState.Added).ToList())
            if (Entry(a.Entity).Property(nameof(IncidentActivity.IncidentId)).CurrentValue is int incidentId && incidentId != 0)
            {
                var inc = ChangeTracker.Entries<Incident>().FirstOrDefault(i => i.Entity.Id == incidentId);
                if (inc is { State: EntityState.Unchanged }) inc.Property(nameof(Incident.Version)).IsModified = true;
            }

        foreach (var e in ChangeTracker.Entries().Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToList())
        {
            if (e.Entity is not (Incident or IncidentActivity)) continue;
            if (e.Entity is Incident && e.State == EntityState.Modified)
                e.Property(nameof(Incident.Version)).CurrentValue = (int)e.Property(nameof(Incident.Version)).CurrentValue! + 1;
            if (e.Entity is Incident)
                pending.Add((e, e.State.ToString(), e.State == EntityState.Added ? null : Snapshot(e, original: true),
                    e.State == EntityState.Deleted ? null : Snapshot(e, original: false)));
        }

        var result = await base.SaveChangesAsync(ct);

        if (pending.Count > 0)
        {
            foreach (var p in pending)
                AuditLogs.Add(new AuditLog
                {
                    Timestamp = DateTime.UtcNow, ActorId = actorId, ActorName = actorName, Action = p.Action,
                    EntityType = nameof(Incident), EntityId = ((Incident)p.Entry.Entity).Id.ToString(), OldValues = p.Old, NewValues = p.New
                });
            await base.SaveChangesAsync(ct);
        }
        return result;
    }

    private static readonly string[] Audited =
        { nameof(Incident.Title), nameof(Incident.Severity), nameof(Incident.Status), nameof(Incident.AssigneeId), nameof(Incident.ResolutionSummary), nameof(Incident.ReopenCount) };

    private static string Snapshot(EntityEntry e, bool original) =>
        JsonSerializer.Serialize(Audited.ToDictionary(n => n, n => (original ? e.Property(n).OriginalValue : e.Property(n).CurrentValue)?.ToString()));
}
