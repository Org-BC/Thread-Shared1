using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using IncidentHub.Web.TaskManagement;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace IncidentHub.Tests;

/// <summary>Runs the real API with the processor replaced by a stub that applies the same rules as the Java module.</summary>
public class TaskApiTests : IClassFixture<TaskApiTests.Factory>
{
    private readonly Factory factory;

    public TaskApiTests(Factory factory) => this.factory = factory;

    [Fact]
    public async Task Api_requires_sign_in()
    {
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var response = await client.GetAsync("/api/tasks");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Create_read_update_and_delete_a_task()
    {
        using var client = await SignInAsync();

        var created = await client.PostAsJsonAsync("/api/tasks", new { title = "  Write docs  ", priority = "high" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var task = await created.Content.ReadFromJsonAsync<TaskItem>();
        Assert.Equal("Write docs", task!.Title);
        Assert.Equal("todo", task.Status);

        var fetched = await client.GetFromJsonAsync<TaskItem>($"/api/tasks/{task.Id}");
        Assert.Equal("high", fetched!.Priority);

        var updated = await client.PutAsJsonAsync($"/api/tasks/{task.Id}",
            new { title = "Write docs", status = "in_progress", priority = "critical", dueDate = "2030-01-15" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        Assert.Equal("in_progress", (await updated.Content.ReadFromJsonAsync<TaskItem>())!.Status);

        var deleted = await client.DeleteAsync($"/api/tasks/{task.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/tasks/{task.Id}")).StatusCode);
    }

    [Fact]
    public async Task Validation_errors_use_the_shared_error_envelope()
    {
        using var client = await SignInAsync();
        var response = await client.PostAsJsonAsync("/api/tasks", new { title = "   " });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var error = doc.RootElement.GetProperty("error");
        Assert.Equal("VALIDATION_FAILED", error.GetProperty("code").GetString());
        Assert.Equal("title", error.GetProperty("details")[0].GetProperty("field").GetString());
    }

    [Fact]
    public async Task Invalid_status_transition_is_rejected_by_the_processor()
    {
        using var client = await SignInAsync();
        var task = await (await client.PostAsJsonAsync("/api/tasks", new { title = "Transition" })).Content.ReadFromJsonAsync<TaskItem>();
        var response = await client.PutAsJsonAsync($"/api/tasks/{task!.Id}", new { title = "Transition", status = "done" });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Contains("INVALID_TRANSITION", await response.Content.ReadAsStringAsync());
    }

    private async Task<HttpClient> SignInAsync()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true, AllowAutoRedirect = false });
        var login = await client.PostAsync("/api/auth/login",
            new StringContent("{\"userName\":\"admin\",\"password\":\"Passw0rd!demo\"}", Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return client;
    }

    public class Factory : WebApplicationFactory<Program>
    {
        private readonly string dbPath = Path.Combine(Path.GetTempPath(), $"taskapi-{Guid.NewGuid():N}.db");

        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder)
        {
            builder.UseSetting(Microsoft.AspNetCore.Hosting.WebHostDefaults.EnvironmentKey, "Testing");
            builder.UseSetting("ConnectionStrings:Default", $"Data Source={dbPath}");
            builder.UseSetting("SeedDemoUsers", "true");
            builder.ConfigureTestServices(services =>
                services.AddHttpClient<TaskProcessingClient>().ConfigurePrimaryHttpMessageHandler(() => new StubProcessor()));
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (File.Exists(dbPath)) File.Delete(dbPath);
        }
    }

    /// <summary>Stands in for the Java processor: same validation, defaults and transition rules.</summary>
    private sealed class StubProcessor : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            using var doc = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct));
            var task = doc.RootElement.GetProperty("task");
            var title = task.TryGetProperty("title", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString()!.Trim() : "";
            var previous = doc.RootElement.TryGetProperty("previousStatus", out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;
            var status = task.TryGetProperty("status", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString()! : "todo";
            var priority = task.TryGetProperty("priority", out var pr) && pr.ValueKind == JsonValueKind.String ? pr.GetString()! : "medium";

            if (title.Length == 0)
                return Json(HttpStatusCode.UnprocessableEntity, new { error = new { code = "VALIDATION_FAILED", message = "The task is not valid.", details = new[] { new { field = "title", message = "Title is required." } } } });
            if (previous is not null && previous != status && !(previous == "todo" && status == "in_progress") && !(previous == "in_progress" && status is "todo" or "done") && !(previous == "done" && status == "in_progress"))
                return Json(HttpStatusCode.UnprocessableEntity, new { error = new { code = "INVALID_TRANSITION", message = $"Status cannot change from {previous} to {status}." } });

            return Json(HttpStatusCode.OK, new { title, description = "", status, priority, dueDate = (string?)null, warnings = Array.Empty<string>() });
        }

        private static HttpResponseMessage Json(HttpStatusCode code, object body) => new(code)
        {
            Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json"),
        };
    }
}
