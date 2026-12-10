using System.Security.Claims;
using IncidentHub.Domain;
using IncidentHub.Web.Data;
using IncidentHub.Web.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IncidentHub.Web.Controllers;

public record IncidentRow(int Id, string Number, string Title, string Severity, string Status, string Assignee, DateTime CreatedAt);

public record AuditRow(DateTime Timestamp, string Actor, string Action, string Entity, string? OldValues, string? NewValues);

public abstract class AppController : Controller
{
    protected Actor Me => new(User.FindFirstValue(ClaimTypes.NameIdentifier)!, User.Identity!.Name!,
        User.FindAll(ClaimTypes.Role).Select(c => c.Value).ToList());
}

[Authorize]
public class DashboardController(DashboardService dash) : AppController
{
    public async Task<IActionResult> Index(int days = 30)
    {
        if (!Me.IsStaff) return RedirectToAction("Index", "Incidents");
        return View(await dash.GetAsync(Math.Clamp(days, 1, 90)));
    }
}

[Authorize]
public class IncidentsController(IncidentService svc, AppDbContext db) : AppController
{
    public async Task<IActionResult> Index(IncidentStatus? status, Severity? severity, string? search, bool mine = false, bool unassigned = false)
    {
        var list = await svc.ListAsync(Me, new IncidentFilter(status, severity, mine ? Me.Id : null, search, unassigned));
        var names = await Names();
        return View(list.Select(i => new IncidentRow(i.Id, i.Number, i.Title, i.Severity.ToString(), i.Status.ToString(),
            i.AssigneeId is null ? "Unassigned" : names.GetValueOrDefault(i.AssigneeId, "?"), i.CreatedAt)).ToList());
    }

    public async Task<IActionResult> Details(int id)
    {
        try
        {
            var i = await svc.GetAsync(Me, id);
            if (i is null) return NotFound();
            ViewBag.Names = await Names();
            ViewBag.Responders = await Responders();
            ViewBag.Me = Me;
            return View(i);
        }
        catch (ForbiddenException) { return Forbid(); }
    }

    public IActionResult Create() => View();

    [HttpPost]
    public async Task<IActionResult> Create(string title, string? description, string? category, Severity severity)
    {
        try
        {
            var i = await svc.CreateAsync(Me, title, description ?? "", category ?? "", severity);
            return RedirectToAction(nameof(Details), new { id = i.Id });
        }
        catch (DomainException ex) { ModelState.AddModelError("", ex.Message); return View(); }
    }

    [HttpPost] public Task<IActionResult> Assign(int id, string assigneeId) => Run(id, () => svc.AssignAsync(Me, id, assigneeId));
    [HttpPost] public Task<IActionResult> Unassign(int id) => Run(id, () => svc.UnassignAsync(Me, id));
    [HttpPost] public Task<IActionResult> Acknowledge(int id) => Run(id, () => svc.AcknowledgeAsync(Me, id));
    [HttpPost] public Task<IActionResult> StartWork(int id) => Run(id, () => svc.StartWorkAsync(Me, id));
    [HttpPost] public Task<IActionResult> ChangeSeverity(int id, Severity severity, string reason) => Run(id, () => svc.ChangeSeverityAsync(Me, id, severity, reason));
    [HttpPost] public Task<IActionResult> Resolve(int id, string summary) => Run(id, () => svc.ResolveAsync(Me, id, summary));
    [HttpPost] public Task<IActionResult> Close(int id) => Run(id, () => svc.CloseAsync(Me, id));
    [HttpPost] public Task<IActionResult> Reopen(int id, string reason) => Run(id, () => svc.ReopenAsync(Me, id, reason));
    [HttpPost] public Task<IActionResult> Comment(int id, string body) => Run(id, () => svc.CommentAsync(Me, id, body));

    private async Task<IActionResult> Run(int id, Func<Task> action)
    {
        try { await action(); TempData["Success"] = "Saved."; }
        catch (DomainException ex) { TempData["Error"] = ex.Message; }
        catch (ForbiddenException) { return Forbid(); }
        catch (DbUpdateConcurrencyException) { TempData["Error"] = "The incident was changed by someone else. Review it and try again."; }
        return RedirectToAction(nameof(Details), new { id });
    }

    private Task<Dictionary<string, string>> Names() => db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.DisplayName);

    private async Task<List<AppUser>> Responders()
    {
        var ids = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id
                         where r.Name == Roles.Responder || r.Name == Roles.Manager || r.Name == Roles.Admin select ur.UserId).Distinct().ToListAsync();
        return await db.Users.Where(u => ids.Contains(u.Id)).OrderBy(u => u.DisplayName).ToListAsync();
    }
}

[Authorize]
public class NotificationsController(AppDbContext db) : AppController
{
    public async Task<IActionResult> Index() =>
        View(await db.Notifications.Where(n => n.UserId == Me.Id).OrderByDescending(n => n.CreatedAt).Take(100).ToListAsync());

    [HttpPost]
    public async Task<IActionResult> ReadAll()
    {
        await db.Notifications.Where(n => n.UserId == Me.Id && !n.IsRead).ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Read(int id)
    {
        var n = await db.Notifications.FirstOrDefaultAsync(x => x.Id == id && x.UserId == Me.Id);
        if (n is null) return NotFound();
        n.IsRead = true;
        await db.SaveChangesAsync();
        return RedirectToAction("Details", "Incidents", new { id = n.IncidentId });
    }
}

[Authorize(Roles = Roles.Leads)]
public class AuditController(AppDbContext db) : AppController
{
    public async Task<IActionResult> Index(string? entityId, string? actor)
    {
        var q = db.AuditLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(entityId)) q = q.Where(a => a.EntityId == entityId);
        if (!string.IsNullOrWhiteSpace(actor)) q = q.Where(a => a.ActorName == actor);
        var rows = await q.OrderByDescending(a => a.Id).Take(5000).ToListAsync();
        return View(rows.Select(a => new AuditRow(a.Timestamp, a.ActorName, a.Action, $"{a.EntityType} #{a.EntityId}", a.OldValues, a.NewValues)).ToList());
    }
}

public class AccountController(SignInManager<AppUser> signIn, AppDbContext db) : Controller
{
    [HttpGet] public IActionResult Login() => View();

    [HttpPost]
    public async Task<IActionResult> Login(string userName, string password, string? returnUrl)
    {
        var r = await signIn.PasswordSignInAsync(userName ?? "", password ?? "", false, lockoutOnFailure: true);
        db.AuditLogs.Add(new AuditLog { Timestamp = DateTime.UtcNow, ActorId = "", ActorName = userName ?? "", Action = r.Succeeded ? "LoginSucceeded" : "LoginFailed", EntityType = "User", EntityId = userName ?? "" });
        await db.SaveChangesAsync();
        if (r.Succeeded) return Url.IsLocalUrl(returnUrl) ? Redirect(returnUrl) : RedirectToAction("Index", "Dashboard");
        ModelState.AddModelError("", r.IsLockedOut ? "Account locked. Try later." : "Invalid user name or password.");
        return View();
    }

    [HttpPost]
    public async Task<IActionResult> Logout() { await signIn.SignOutAsync(); return RedirectToAction(nameof(Login)); }

    public IActionResult Denied() => View();

    [IgnoreAntiforgeryToken]
    public IActionResult Error() => View("~/Views/Shared/Error.cshtml");
}
