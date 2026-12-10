using IncidentHub.Domain;
using Xunit;

namespace IncidentHub.Tests;

public class IncidentTests
{
    private static readonly DateTime T0 = new(2025, 1, 1, 12, 0, 0, DateTimeKind.Utc);
    private static Incident New(Severity s = Severity.Sev3Medium) => Incident.Create("DB down", "desc", "Infra", s, "rep", T0);

    [Fact]
    public void Create_starts_open_with_timeline_entry()
    {
        var i = New();
        Assert.Equal(IncidentStatus.Open, i.Status);
        Assert.Single(i.Activities);
        Assert.Equal(ActivityType.Created, i.Activities[0].Type);
    }

    [Fact]
    public void Create_requires_title() =>
        Assert.Throws<DomainException>(() => Incident.Create(" ", "", "", Severity.Sev1Critical, "r", T0));

    [Fact]
    public void Assign_acknowledges_open_incident()
    {
        var i = New();
        i.Assign("resp", "mgr", T0.AddMinutes(10));
        Assert.Equal("resp", i.AssigneeId);
        Assert.Equal(IncidentStatus.Acknowledged, i.Status);
        Assert.Equal(T0.AddMinutes(10), i.AcknowledgedAt);
    }

    [Fact]
    public void Severity_change_requires_reason_and_is_logged()
    {
        var i = New();
        Assert.Throws<DomainException>(() => i.ChangeSeverity(Severity.Sev1Critical, "", "a", T0));
        i.ChangeSeverity(Severity.Sev1Critical, "customer impact", "a", T0);
        Assert.Equal(Severity.Sev1Critical, i.Severity);
        Assert.Contains(i.Activities, a => a.Type == ActivityType.SeverityChanged);
    }

    [Fact]
    public void Resolve_requires_summary_then_reopen_requires_reason_and_counts()
    {
        var i = New();
        Assert.Throws<DomainException>(() => i.Resolve("", "a", T0));
        i.Resolve("restarted", "a", T0.AddHours(1));
        Assert.Equal(IncidentStatus.Resolved, i.Status);
        Assert.Throws<DomainException>(() => i.Reopen("", "a", T0));
        i.Reopen("came back", "a", T0.AddHours(2));
        Assert.Equal(IncidentStatus.Open, i.Status);
        Assert.Equal(1, i.ReopenCount);
        Assert.Null(i.ResolvedAt);
    }

    [Fact]
    public void Cannot_reopen_open_or_resolve_twice()
    {
        var i = New();
        Assert.Throws<DomainException>(() => i.Reopen("x", "a", T0));
        i.Resolve("fixed", "a", T0);
        Assert.Throws<DomainException>(() => i.Resolve("again", "a", T0));
    }

    [Fact]
    public void Closed_incident_cannot_be_modified_until_reopened()
    {
        var i = New();
        i.Resolve("fixed", "a", T0);
        i.Close("m", T0);
        Assert.Throws<DomainException>(() => i.Assign("x", "m", T0));
        i.Reopen("regression", "m", T0);
        i.Assign("x", "m", T0);
    }

    [Fact]
    public void Close_only_from_resolved() =>
        Assert.Throws<DomainException>(() => New().Close("m", T0));
}
