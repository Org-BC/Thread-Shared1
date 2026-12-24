using System.Net.Http.Json;
using System.Text.Json;
using IncidentHub.Web.Api;

namespace IncidentHub.Web.TaskManagement;

/// <summary>Calls the Java task processing module (Code-Studio-Cloud-Agent-Testing-1/task-processor) over HTTP.</summary>
public class TaskProcessingClient(HttpClient http)
{
    public async Task<ProcessedTask> ProcessAsync(TaskPayload task, string? previousStatus, CancellationToken ct)
    {
        HttpResponseMessage response;
        try
        {
            response = await http.PostAsJsonAsync("process", new { task, previousStatus }, ct);
        }
        catch (HttpRequestException)
        {
            throw Unavailable();
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw Unavailable();
        }

        using (response)
        {
            if (response.IsSuccessStatusCode)
            {
                var processed = await response.Content.ReadFromJsonAsync<ProcessedTask>(ct);
                return processed ?? throw Unavailable();
            }

            var envelope = await TryReadErrorAsync(response, ct);
            if (envelope is null) throw new TaskApiException(502, ApiErrorCodes.ProcessingUnavailable, "Task processing returned an unexpected response.");
            var details = envelope.Details?.Select(d => new FieldError(d.Field, d.Message)).ToList();
            return envelope.Code switch
            {
                ApiErrorCodes.ValidationFailed or ApiErrorCodes.InvalidTransition =>
                    throw new TaskApiException(422, envelope.Code, envelope.Message, details),
                _ => throw new TaskApiException(502, ApiErrorCodes.ProcessingUnavailable, envelope.Message),
            };
        }
    }

    private static async Task<ProcessorError?> TryReadErrorAsync(HttpResponseMessage response, CancellationToken ct)
    {
        try
        {
            var body = await response.Content.ReadFromJsonAsync<ProcessorErrorEnvelope>(ct);
            return body?.Error;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static TaskApiException Unavailable() =>
        new(503, ApiErrorCodes.ProcessingUnavailable, "The task processing service is unavailable.");

    private sealed record ProcessorErrorEnvelope(ProcessorError Error);
    private sealed record ProcessorError(string Code, string Message, List<ProcessorFieldError>? Details);
    private sealed record ProcessorFieldError(string Field, string Message);
}

public record ProcessedTask(string Title, string Description, string Status, string Priority, string? DueDate, List<string> Warnings);
