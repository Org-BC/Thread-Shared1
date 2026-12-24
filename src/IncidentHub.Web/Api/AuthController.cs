using IncidentHub.Web.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace IncidentHub.Web.Api;

[ApiController]
[Route("api/auth")]
[IgnoreAntiforgeryToken]
public class AuthController(SignInManager<AppUser> signIn, UserManager<AppUser> users) : ControllerBase
{
    public record LoginRequest(string UserName, string Password);

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        var result = await signIn.PasswordSignInAsync(request.UserName, request.Password, isPersistent: false, lockoutOnFailure: true);
        if (!result.Succeeded)
            return Unauthorized(new ApiErrorBody(new ApiError(ApiErrorCodes.Unauthorized, "Invalid user name or password.")));
        var user = await users.FindByNameAsync(request.UserName);
        return Ok(new { userName = user!.UserName, displayName = user.DisplayName });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me()
    {
        var user = await users.GetUserAsync(User);
        return user is null
            ? Unauthorized(new ApiErrorBody(new ApiError(ApiErrorCodes.Unauthorized, "Sign in required.")))
            : Ok(new { userName = user.UserName, displayName = user.DisplayName });
    }
}
