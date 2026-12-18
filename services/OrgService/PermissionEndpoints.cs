using Contracts.Security;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Primitives;

using OrgService.Data;
using OrgService.Domain;


namespace OrgService;

public record UserPermissionsDto(IReadOnlyList<string> All, IReadOnlyList<string> Defaults, IReadOnlyList<string> Extra);
public record PermissionKeysDto(IReadOnlyList<string> Permissions);
public record SaveUserPermissionsRequest(List<string> Extra);
public record FeatureStatusDto(string Key, string Status);

public static class PermissionEndpoints
{
    private static readonly string[] FeatureStatuses = ["Working", "ComingSoon", "Maintenance"];

    public static void MapPermissionEndpoints(this WebApplication app)
    {
        app.MapGet("/api/org/me/permissions", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
        {
            Employee? me = await ActorAsync(ctx, db, ct);
            IReadOnlyList<string> keys = me is null ? [] : await EffectiveAsync(me, db, ct);
            return Results.Ok(new PermissionKeysDto(keys));
        });

        app.MapGet("/api/org/admin/users/{id:guid}/permissions",
            async (Guid id, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
            {
                if (!Holds(ctx, "users.manage"))
                {
                    return Forbidden();
                }

                Employee? user = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct);
                return user is null ? Results.NotFound() : Results.Ok(await DescribeAsync(user, db, ct));
            });

        app.MapPut("/api/org/admin/users/{id:guid}/permissions",
            async (Guid id, SaveUserPermissionsRequest request, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
            {
                if (!Holds(ctx, "users.manage"))
                {
                    return Forbidden();
                }

                Employee? user = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct);
                if (user is null)
                {
                    return Results.NotFound();
                }

                if (request.Extra is null || request.Extra.Any(key => !PermissionCatalog.All.Contains(key)))
                {
                    return Results.BadRequest(new { error = "Unknown permission key." });
                }

                db.UserPermissions.RemoveRange(db.UserPermissions.Where(p => p.EmployeeId == id));
                db.UserPermissions.AddRange(request.Extra.Distinct()
                    .Except(PermissionCatalog.Defaults(user.Role))
                    .Select(key => new UserPermission { EmployeeId = id, Key = key }));
                await db.SaveChangesAsync(ct);
                app.Logger.LogInformation("Permissions of {UserId} changed by {ActorId}", id, ActorId(ctx));
                return Results.Ok(await DescribeAsync(user, db, ct));
            });

        // Status comes from configuration (Features:<key>); anything not listed is Working.
        app.MapGet("/api/org/features", (IConfiguration config) => Results.Ok(config.GetSection("Features").GetChildren()
            .Select(s => new FeatureStatusDto(s.Key,
                FeatureStatuses.FirstOrDefault(v => string.Equals(v, s.Value, StringComparison.OrdinalIgnoreCase))
                    ?? "Working"))
            .ToList()));
    }

    private static Guid? ActorId(HttpContext ctx) =>
        ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out StringValues val) && Guid.TryParse(val.ToString(), out Guid id)
            ? id
            : null;

    private static async Task<Employee?> ActorAsync(HttpContext ctx, OrgDbContext db, CancellationToken ct)
    {
        Guid? id = ActorId(ctx);
        return id is null ? null : await db.Employees.FirstOrDefaultAsync(e => e.Id == id && e.IsActive, ct);
    }

    private static async Task<IReadOnlyList<string>> EffectiveAsync(Employee user, OrgDbContext db, CancellationToken ct) =>
        PermissionCatalog.Effective(user.Role,
            await db.UserPermissions.Where(p => p.EmployeeId == user.Id).Select(p => p.Key).ToListAsync(ct));

    private static bool Holds(HttpContext ctx, string key) =>
        ctx.Request.Headers.TryGetValue(InternalHeaders.UserPermissions, out StringValues val) &&
        val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Contains(key, StringComparer.OrdinalIgnoreCase);

    private static async Task<UserPermissionsDto> DescribeAsync(Employee user, OrgDbContext db, CancellationToken ct) =>
        new(PermissionCatalog.All, PermissionCatalog.Defaults(user.Role),
            await db.UserPermissions.Where(p => p.EmployeeId == user.Id).Select(p => p.Key).ToListAsync(ct));

    private static IResult Forbidden() =>
        Results.Json(new { error = "You do not have permission to manage users." }, statusCode: StatusCodes.Status403Forbidden);
}
