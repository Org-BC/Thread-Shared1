namespace IncidentHub.Domain;

public enum Severity { Sev1Critical = 1, Sev2High = 2, Sev3Medium = 3, Sev4Low = 4 }

public enum IncidentStatus { Open, Acknowledged, InProgress, Resolved, Closed }

public enum ActivityType { Created, SeverityChanged, Assigned, Unassigned, StatusChanged, Commented, Resolved, Reopened }

public static class Roles
{
    public const string Reporter = "Reporter", Responder = "Responder", Manager = "Manager", Admin = "Admin";
    public static readonly string[] All = { Reporter, Responder, Manager, Admin };
    public const string Staff = "Responder,Manager,Admin";
    public const string Leads = "Manager,Admin";
}

public class DomainException(string message) : Exception(message);

public class Incident
{
    public int Id { get; private set; }
    public string Title { get; private set; } = "";
    public string Description { get; private set; } = "";
    public string Category { get; private set; } = "General";
    public Severity Severity { get; private set; }
    public IncidentStatus Status { get; private set; }
    public string ReportedById { get; private set; } = "";
    public string? AssigneeId { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime UpdatedAt { get; private set; }
    public DateTime? AcknowledgedAt { get; private set; }
    public DateTime? ResolvedAt { get; private set; }
    public string? ResolutionSummary { get; private set; }
    public int ReopenCount { get; private set; }
    public int Version { get; private set; }

    public string Number => $"INC-{1000 + Id}";

    public List<IncidentActivity> Activities { get; private set; } = new();

    private Incident() { }

    public static Incident Create(string title, string description, string category, Severity severity, string reporterId, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(title)) throw new DomainException("Title is required.");
        if (title.Length > 200) throw new DomainException("Title must be 200 characters or fewer.");
        var i = new Incident
        {
            Title = title.Trim(), Description = description ?? "", Category = string.IsNullOrWhiteSpace(category) ? "General" : category.Trim(),
            Severity = severity, Status = IncidentStatus.Open, ReportedById = reporterId, CreatedAt = now, UpdatedAt = now
        };
        i.Log(ActivityType.Created, reporterId, $"Incident created with severity {severity}.", now);
        return i;
    }

    public void ChangeSeverity(Severity severity, string reason, string actorId, DateTime now)
    {
        EnsureNotClosed();
        if (string.IsNullOrWhiteSpace(reason)) throw new DomainException("A reason is required to change severity.");
        if (severity == Severity) return;
        var old = Severity;
        Severity = severity;
        Log(ActivityType.SeverityChanged, actorId, $"Severity changed from {old} to {severity}. Reason: {reason}", now);
    }

    public void Assign(string assigneeId, string actorId, DateTime now)
    {
        EnsureNotClosed();
        if (string.IsNullOrWhiteSpace(assigneeId)) throw new DomainException("Assignee is required.");
        if (assigneeId == AssigneeId) return;
        AssigneeId = assigneeId;
        Log(ActivityType.Assigned, actorId, "Incident assigned.", now, assigneeId);
        if (Status == IncidentStatus.Open) MoveTo(IncidentStatus.Acknowledged, actorId, now);
    }

    public void Unassign(string actorId, DateTime now)
    {
        EnsureNotClosed();
        if (AssigneeId is null) return;
        AssigneeId = null;
        Log(ActivityType.Unassigned, actorId, "Incident unassigned.", now);
    }

    public void Acknowledge(string actorId, DateTime now)
    {
        if (Status != IncidentStatus.Open) throw new DomainException($"Cannot acknowledge an incident that is {Status}.");
        MoveTo(IncidentStatus.Acknowledged, actorId, now);
    }

    public void StartWork(string actorId, DateTime now)
    {
        if (Status != IncidentStatus.Acknowledged) throw new DomainException($"Cannot start work on an incident that is {Status}.");
        MoveTo(IncidentStatus.InProgress, actorId, now);
    }

    public void Resolve(string summary, string actorId, DateTime now)
    {
        if (Status is IncidentStatus.Resolved or IncidentStatus.Closed) throw new DomainException($"Incident is already {Status}.");
        if (string.IsNullOrWhiteSpace(summary)) throw new DomainException("A resolution summary is required.");
        Status = IncidentStatus.Resolved;
        ResolvedAt = now;
        ResolutionSummary = summary.Trim();
        Touch(now);
        Log(ActivityType.Resolved, actorId, $"Incident resolved: {ResolutionSummary}", now);
    }

    public void Close(string actorId, DateTime now)
    {
        if (Status != IncidentStatus.Resolved) throw new DomainException("Only resolved incidents can be closed.");
        MoveTo(IncidentStatus.Closed, actorId, now);
    }

    public void Reopen(string reason, string actorId, DateTime now)
    {
        if (Status is not (IncidentStatus.Resolved or IncidentStatus.Closed)) throw new DomainException("Only resolved or closed incidents can be reopened.");
        if (string.IsNullOrWhiteSpace(reason)) throw new DomainException("A reason is required to reopen.");
        Status = IncidentStatus.Open;
        ResolvedAt = null;
        ResolutionSummary = null;
        ReopenCount++;
        Touch(now);
        Log(ActivityType.Reopened, actorId, $"Incident reopened. Reason: {reason}", now);
    }

    public void AddComment(string body, string actorId, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(body)) throw new DomainException("Comment cannot be empty.");
        Touch(now);
        Log(ActivityType.Commented, actorId, body.Trim(), now);
    }

    private void MoveTo(IncidentStatus s, string actorId, DateTime now)
    {
        var old = Status;
        Status = s;
        if (s == IncidentStatus.Acknowledged) AcknowledgedAt ??= now;
        Touch(now);
        Log(ActivityType.StatusChanged, actorId, $"Status changed from {old} to {s}.", now);
    }

    private void EnsureNotClosed()
    {
        if (Status == IncidentStatus.Closed) throw new DomainException("Closed incidents cannot be modified. Reopen first.");
    }

    private void Touch(DateTime now) => UpdatedAt = now;

    private void Log(ActivityType type, string actorId, string message, DateTime now, string? targetUserId = null)
    {
        UpdatedAt = now;
        Activities.Add(new IncidentActivity { Type = type, ActorId = actorId, Message = message, Timestamp = now, TargetUserId = targetUserId });
    }
}

public class IncidentActivity
{
    public int Id { get; set; }
    public int IncidentId { get; set; }
    public ActivityType Type { get; set; }
    public string ActorId { get; set; } = "";
    public string? TargetUserId { get; set; }
    public string Message { get; set; } = "";
    public DateTime Timestamp { get; set; }
}

public class Notification
{
    public int Id { get; set; }
    public string UserId { get; set; } = "";
    public int IncidentId { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AuditLog
{
    public int Id { get; set; }
    public DateTime Timestamp { get; set; }
    public string ActorId { get; set; } = "";
    public string ActorName { get; set; } = "";
    public string Action { get; set; } = "";
    public string EntityType { get; set; } = "";
    public string EntityId { get; set; } = "";
    public string? OldValues { get; set; }
    public string? NewValues { get; set; }
}
