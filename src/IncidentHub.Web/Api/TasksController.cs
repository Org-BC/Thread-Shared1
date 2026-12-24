using IncidentHub.Web.TaskManagement;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IncidentHub.Web.Api;

[ApiController]
[Route("api/tasks")]
[Authorize]
[IgnoreAntiforgeryToken]
public class TasksController(TaskService tasks) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<TaskItem>>> List(CancellationToken ct) =>
        Ok(await tasks.ListAsync(ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<TaskItem>> Get(int id, CancellationToken ct) =>
        Ok(await tasks.GetAsync(id, ct));

    [HttpPost]
    public async Task<ActionResult<TaskItem>> Create([FromBody] TaskPayload payload, CancellationToken ct)
    {
        var task = await tasks.CreateAsync(payload, ct);
        return CreatedAtAction(nameof(Get), new { id = task.Id }, task);
    }

    /// <summary>Full replacement; the processor checks the status transition from the stored status.</summary>
    [HttpPut("{id:int}")]
    public async Task<ActionResult<TaskItem>> Update(int id, [FromBody] TaskPayload payload, CancellationToken ct) =>
        Ok(await tasks.UpdateAsync(id, payload, ct));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await tasks.DeleteAsync(id, ct);
        return NoContent();
    }
}
