namespace IncidentHub.Web.TaskManagement;

/// <summary>A task. Status and priority use the wire values shared with the frontend and processor: todo, in_progress, done / low, medium, high, critical.</summary>
public class TaskItem
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Status { get; set; } = "todo";
    public string Priority { get; set; } = "medium";
    public string? DueDate { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public record TaskPayload(string? Title, string? Description, string? Status, string? Priority, string? DueDate);
