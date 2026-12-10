using IncidentHub.Domain;
using IncidentHub.Web.Services;
using Microsoft.AspNetCore.Identity;

namespace IncidentHub.Web.Data;

public static class Seed
{
    public const string DemoPassword = "Passw0rd!demo";

    public static async Task RunAsync(IServiceProvider sp)
    {
        var roles = sp.GetRequiredService<RoleManager<IdentityRole>>();
        var users = sp.GetRequiredService<UserManager<AppUser>>();
        foreach (var r in Roles.All)
            if (!await roles.RoleExistsAsync(r)) await roles.CreateAsync(new IdentityRole(r));

        foreach (var (name, role) in new[] { ("admin", Roles.Admin), ("manager", Roles.Manager), ("responder", Roles.Responder), ("responder2", Roles.Responder), ("reporter", Roles.Reporter) })
        {
            if (await users.FindByNameAsync(name) != null) continue;
            var u = new AppUser { UserName = name, Email = $"{name}@example.com", DisplayName = char.ToUpper(name[0]) + name[1..], EmailConfirmed = true };
            var res = await users.CreateAsync(u, DemoPassword);
            if (res.Succeeded) await users.AddToRoleAsync(u, role);
        }

        var db = sp.GetRequiredService<AppDbContext>();
        if (db.Incidents.Any()) return;
        var reporter = (await users.FindByNameAsync("reporter"))!;
        var resp = (await users.FindByNameAsync("responder"))!;
        var mgr = new Actor((await users.FindByNameAsync("manager"))!.Id, "Manager", new[] { Roles.Manager });
        var rep = new Actor(reporter.Id, "Reporter", new[] { Roles.Reporter });
        var svc = new IncidentService(db);
        var a = await svc.CreateAsync(rep, "Payment API returning 500s", "Checkout failing for ~30% of requests.", "Payments", Severity.Sev1Critical);
        await svc.AssignAsync(mgr, a.Id, resp.Id);
        await svc.CreateAsync(rep, "Slow search results", "Search p95 above 4s.", "Search", Severity.Sev3Medium);
        await svc.CreateAsync(rep, "Typo on pricing page", "", "Website", Severity.Sev4Low);
    }
}
