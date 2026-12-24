namespace IncidentHub.Web.Api;

/// <summary>Error codes shared with @taskapp/shared (rmahalakshmi.sfi0021-project/packages/task-shared).</summary>
public static class ApiErrorCodes
{
    public const string ValidationFailed = "VALIDATION_FAILED";
    public const string NotFound = "NOT_FOUND";
    public const string InvalidTransition = "INVALID_TRANSITION";
    public const string Unauthorized = "UNAUTHORIZED";
    public const string ProcessingUnavailable = "PROCESSING_UNAVAILABLE";
    public const string InternalError = "INTERNAL_ERROR";
}

public record FieldError(string Field, string Message);

public record ApiError(string Code, string Message, IReadOnlyList<FieldError>? Details = null);

public record ApiErrorBody(ApiError Error);

public class TaskApiException(int status, string code, string message, IReadOnlyList<FieldError>? details = null)
    : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public IReadOnlyList<FieldError> Details { get; } = details ?? [];
}

/// <summary>Turns TaskApiException into the shared error envelope for /api requests.</summary>
public class ApiErrorMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (TaskApiException ex) when (!context.Response.HasStarted)
        {
            context.Response.StatusCode = ex.Status;
            await context.Response.WriteAsJsonAsync(new ApiErrorBody(new ApiError(ex.Code, ex.Message, ex.Details.Count > 0 ? ex.Details : null)));
        }
    }
}
