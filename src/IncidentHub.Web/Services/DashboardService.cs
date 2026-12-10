using IncidentHub.Domain;
using IncidentHub.Web.Data;
using Microsoft.EntityFrameworkCore;

namespace IncidentHub.Web.Services;

public record DailyPoint(DateTime Day, int Created, int Resolved);
public record SeverityStat(Severity Severity, int Open, double? MttaMinutes, double? MttrMinutes, double? SlaCompliancePct);
public record WorkloadItem(string Name, int Open);

public class DashboardData
{
    public int Days { get; init; }
    public int TotalOpen { get; init; }
    public int Unassigned { get; init; }
    public Incident? Oldest { get; init; }
    public double ReopenRatePct { get; init; }
    public List<SeverityStat> BySeverity { get; init; } = new();
    public List<DailyPoint> Daily { get; init; } = new();
    public List<WorkloadItem> Workload { get; init; } = new();
    public List<Incident> NeedsAttention { get; init; } = new();
}

public class DashboardService(AppDbContext db, Func<DateTime>? clock = null)
{
    private readonly Func<DateTime> now = clock ?? (() => DateTime.UtcNow);

    // Resolution targets in hours per severity.
    public static readonly Dictionary<Severity, double> ResolveTargetHours = new()
    {
        [Severity.Sev1Critical] = 4, [Severity.Sev2High] = 8, [Severity.Sev3Medium] = 72, [Severity.Sev4Low] = 168
    };

    public async Task<DashboardData> GetAsync(int days)
    {
        var to = now();
        var from = to.Date.AddDays(-(days - 1));
        var all = await db.Incidents.AsNoTracking().ToListAsync();
        var open = all.Where(i => i.Status is not (IncidentStatus.Resolved or IncidentStatus.Closed)).ToList();
        var inRange = all.Where(i => i.CreatedAt >= from).ToList();
        var resolvedInRange = all.Where(i => i.ResolvedAt >= from).ToList();

        var stats = Enum.GetValues<Severity>().Select(s =>
        {
            var created = inRange.Where(i => i.Severity == s).ToList();
            var acked = created.Where(i => i.AcknowledgedAt != null).Select(i => (i.AcknowledgedAt!.Value - i.CreatedAt).TotalMinutes).ToList();
            var res = created.Where(i => i.ResolvedAt != null).ToList();
            var times = res.Select(i => (i.ResolvedAt!.Value - i.CreatedAt).TotalMinutes).ToList();
            var met = res.Count(i => (i.ResolvedAt!.Value - i.CreatedAt).TotalHours <= ResolveTargetHours[s]);
            return new SeverityStat(s, open.Count(i => i.Severity == s),
                acked.Count > 0 ? acked.Average() : null, times.Count > 0 ? times.Average() : null,
                res.Count > 0 ? 100.0 * met / res.Count : null);
        }).ToList();

        var daily = Enumerable.Range(0, days).Select(n => from.AddDays(n))
            .Select(d => new DailyPoint(d, all.Count(i => i.CreatedAt.Date == d), all.Count(i => i.ResolvedAt?.Date == d))).ToList();

        var names = await db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.DisplayName);
        var workload = open.Where(i => i.AssigneeId != null).GroupBy(i => i.AssigneeId!)
            .Select(g => new WorkloadItem(names.GetValueOrDefault(g.Key, g.Key), g.Count())).OrderByDescending(w => w.Open).ToList();

        var attention = open.Where(i => i.Severity <= Severity.Sev2High || i.AssigneeId == null
                || (now() - i.CreatedAt).TotalHours > ResolveTargetHours[i.Severity])
            .OrderBy(i => i.Severity).ThenBy(i => i.CreatedAt).Take(10).ToList();

        return new DashboardData
        {
            Days = days, TotalOpen = open.Count, Unassigned = open.Count(i => i.AssigneeId == null),
            Oldest = open.OrderBy(i => i.CreatedAt).FirstOrDefault(),
            ReopenRatePct = resolvedInRange.Count == 0 ? 0 : 100.0 * resolvedInRange.Count(i => i.ReopenCount > 0) / resolvedInRange.Count,
            BySeverity = stats, Daily = daily, Workload = workload, NeedsAttention = attention
        };
    }
}
