using IncidentHub.Web.Api;
using IncidentHub.Web.Data;
using Microsoft.EntityFrameworkCore;

namespace IncidentHub.Web.TaskManagement;

public class TaskService(AppDbContext db, TaskProcessingClient processing)
{
    public Task<List<TaskItem>> ListAsync(CancellationToken ct) =>
        db.Tasks.OrderBy(t => t.Id).ToListAsync(ct);

    public async Task<TaskItem> GetAsync(int id, CancellationToken ct) =>
        await db.Tasks.FindAsync([id], ct) ?? throw NotFound(id);

    public async Task<TaskItem> CreateAsync(TaskPayload payload, CancellationToken ct)
    {
        var processed = await processing.ProcessAsync(payload, null, ct);
        var now = DateTimeOffset.UtcNow;
        var task = new TaskItem
        {
            Title = processed.Title,
            Description = processed.Description,
            Status = processed.Status,
            Priority = processed.Priority,
            DueDate = processed.DueDate,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Tasks.Add(task);
        await db.SaveChangesAsync(ct);
        return task;
    }

    public async Task<TaskItem> UpdateAsync(int id, TaskPayload payload, CancellationToken ct)
    {
        var task = await GetAsync(id, ct);
        var processed = await processing.ProcessAsync(payload, task.Status, ct);
        task.Title = processed.Title;
        task.Description = processed.Description;
        task.Status = processed.Status;
        task.Priority = processed.Priority;
        task.DueDate = processed.DueDate;
        task.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return task;
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var task = await GetAsync(id, ct);
        db.Tasks.Remove(task);
        await db.SaveChangesAsync(ct);
    }

    private static TaskApiException NotFound(int id) =>
        new(404, ApiErrorCodes.NotFound, $"Task {id} was not found.");
}
