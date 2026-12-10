using Contracts.Security;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;
using OrgService.Middleware;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<OrgDbContext>((sp, options) =>
{
    var cfg = sp.GetRequiredService<IConfiguration>();
    if (cfg.GetValue<bool>("UseInMemoryDb"))
    {
        options.UseInMemoryDatabase("org_test_db");
    }
    else
    {
        options.UseNpgsql(cfg.GetConnectionString("OrgDb"));
    }
});

builder.Services.AddValidatorsFromAssemblyContaining<CreateCycleValidator>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
    if (!app.Configuration.GetValue<bool>("UseInMemoryDb"))
    {
        await db.Database.EnsureCreatedAsync();
    }
    await OrgSeedData.SeedAsync(db);
}

app.UseMiddleware<InternalGatewayMiddleware>();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "OrgService" }));

static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out var val) && Guid.TryParse(val.ToString(), out var id)
        ? id
        : null;

static bool HasRole(HttpContext ctx, string role)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserRoles, out var val))
        return false;
    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Any(r => string.Equals(r, role, StringComparison.OrdinalIgnoreCase));
}

app.MapGet("/api/org/dev-users", async (OrgDbContext db, IConfiguration cfg, IHostEnvironment env, CancellationToken ct) =>
{
    if (!env.IsDevelopment() || !cfg.GetValue<bool>("DevAuth:Enabled"))
        return Results.NotFound();

    var users = await db.Employees
        .Include(e => e.Department)
        .Where(e => e.IsActive)
        .OrderBy(e => e.EmployeeCode)
        .Select(e => new
        {
            e.Id,
            e.EmployeeCode,
            e.FullName,
            e.Email,
            e.Designation,
            DepartmentName = e.Department != null ? e.Department.Name : "",
            e.Role
        })
        .ToListAsync(ct);

    return Results.Ok(users);
});

app.MapGet("/api/org/me", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var emp = await db.Employees.Include(e => e.Department).FirstOrDefaultAsync(e => e.Id == actorId.Value, ct);
    if (emp is null) return Results.NotFound();

    var l1 = emp.L1ManagerId.HasValue
        ? await db.Employees.FirstOrDefaultAsync(e => e.Id == emp.L1ManagerId.Value, ct)
        : null;

    return Results.Ok(new EmployeeSummaryDto(
        emp.Id, emp.EmployeeCode, emp.FullName, emp.Email, emp.Designation,
        emp.DepartmentId, emp.Department?.Name ?? "", emp.L1ManagerId, l1?.FullName, l1?.Email,
        emp.L2ManagerId, emp.Role));
});

app.MapGet("/api/org/cycles", async (OrgDbContext db, CancellationToken ct) =>
{
    var cycles = await db.AppraisalCycles
        .OrderByDescending(c => c.CreatedAtUtc)
        .Select(c => new CycleDto(
            c.Id, c.Name, c.FiscalYear, c.Status.ToString(),
            c.GoalSettingStart, c.GoalSettingEnd, c.MinKras, c.MaxKras,
            c.Snapshots.Count, c.CreatedAtUtc, c.ActivatedAtUtc))
        .ToListAsync(ct);
    return Results.Ok(cycles);
});

app.MapPost("/api/org/cycles", async (
    HttpContext ctx,
    CreateCycleRequest request,
    IValidator<CreateCycleRequest> validator,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Hr)) return Results.Json(new { error = "Forbidden" }, statusCode: StatusCodes.Status403Forbidden);

    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
        return Results.ValidationProblem(validation.ToDictionary());

    var cycle = new AppraisalCycle
    {
        Id = Guid.NewGuid(),
        Name = request.Name.Trim(),
        FiscalYear = request.FiscalYear.Trim(),
        Status = CycleStatus.Draft,
        GoalSettingStart = request.GoalSettingStart,
        GoalSettingEnd = request.GoalSettingEnd,
        MinKras = request.MinKras,
        MaxKras = request.MaxKras,
        CreatedBy = actorId.Value
    };

    db.AppraisalCycles.Add(cycle);
    await db.SaveChangesAsync(ct);

    return Results.Created($"/api/org/cycles/{cycle.Id}", new CycleDto(
        cycle.Id, cycle.Name, cycle.FiscalYear, cycle.Status.ToString(),
        cycle.GoalSettingStart, cycle.GoalSettingEnd, cycle.MinKras, cycle.MaxKras,
        0, cycle.CreatedAtUtc, cycle.ActivatedAtUtc));
});

app.MapPost("/api/org/cycles/{id:guid}/activate", async (
    Guid id,
    HttpContext ctx,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Hr)) return Results.Json(new { error = "Forbidden" }, statusCode: StatusCodes.Status403Forbidden);

    var cycle = await db.AppraisalCycles.Include(c => c.Snapshots).FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null) return Results.NotFound();

    if (cycle.Status == CycleStatus.Closed)
        return Results.Conflict(new { error = "Closed cycles cannot be reactivated." });

    cycle.Status = CycleStatus.Active;
    cycle.ActivatedAtUtc ??= DateTime.UtcNow;

    if (cycle.Snapshots.Count == 0)
    {
        var activeEmployees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
        var snapshots = activeEmployees.Select(e => new CycleEmployeeSnapshot
        {
            Id = Guid.NewGuid(),
            CycleId = cycle.Id,
            EmployeeId = e.Id,
            DepartmentId = e.DepartmentId,
            DepartmentName = e.Department?.Name ?? "",
            L1ManagerId = e.L1ManagerId,
            L2ManagerId = e.L2ManagerId,
            Designation = e.Designation,
            SnapshotAtUtc = DateTime.UtcNow
        });
        await db.CycleEmployeeSnapshots.AddRangeAsync(snapshots, ct);
    }

    await db.SaveChangesAsync(ct);

    var snapshotCount = await db.CycleEmployeeSnapshots.CountAsync(s => s.CycleId == cycle.Id, ct);
    return Results.Ok(new CycleDto(
        cycle.Id, cycle.Name, cycle.FiscalYear, cycle.Status.ToString(),
        cycle.GoalSettingStart, cycle.GoalSettingEnd, cycle.MinKras, cycle.MaxKras,
        snapshotCount, cycle.CreatedAtUtc, cycle.ActivatedAtUtc));
});

app.MapGet("/api/org/team", async (Guid? cycleId, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var isHr = HasRole(ctx, AppRoles.Hr);
    var isManager = HasRole(ctx, AppRoles.L1Manager) || HasRole(ctx, AppRoles.L2Manager);
    if (!isHr && !isManager) return Results.Json(new { error = "Forbidden" }, statusCode: StatusCodes.Status403Forbidden);

    var targetCycleId = cycleId;
    if (targetCycleId is null)
    {
        targetCycleId = await db.AppraisalCycles
            .Where(c => c.Status == CycleStatus.Active)
            .Select(c => (Guid?)c.Id)
            .FirstOrDefaultAsync(ct);
    }

    var employees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
    var empLookup = employees.ToDictionary(e => e.Id);

    if (targetCycleId.HasValue)
    {
        var snapshots = await db.CycleEmployeeSnapshots
            .Where(s => s.CycleId == targetCycleId.Value)
            .ToListAsync(ct);

        if (snapshots.Count > 0)
        {
            var filteredSnapshots = isHr
                ? snapshots.Where(s => s.EmployeeId != actorId.Value)
                : snapshots.Where(s => s.L1ManagerId == actorId.Value || s.L2ManagerId == actorId.Value);

            var result = filteredSnapshots
                .Where(s => empLookup.ContainsKey(s.EmployeeId))
                .Select(s =>
                {
                    var e = empLookup[s.EmployeeId];
                    var l1 = s.L1ManagerId.HasValue && empLookup.TryGetValue(s.L1ManagerId.Value, out var mgr) ? mgr : null;
                    return new EmployeeSummaryDto(
                        e.Id, e.EmployeeCode, e.FullName, e.Email, s.Designation,
                        s.DepartmentId, s.DepartmentName, s.L1ManagerId, l1?.FullName, l1?.Email,
                        s.L2ManagerId, e.Role);
                })
                .OrderBy(e => e.FullName)
                .ToList();

            return Results.Ok(result);
        }
    }

    var filteredLive = isHr
        ? employees.Where(e => e.Id != actorId.Value)
        : employees.Where(e => e.L1ManagerId == actorId.Value || e.L2ManagerId == actorId.Value);

    var liveResult = filteredLive
        .Select(e =>
        {
            var l1 = e.L1ManagerId.HasValue && empLookup.TryGetValue(e.L1ManagerId.Value, out var mgr) ? mgr : null;
            return new EmployeeSummaryDto(
                e.Id, e.EmployeeCode, e.FullName, e.Email, e.Designation,
                e.DepartmentId, e.Department?.Name ?? "", e.L1ManagerId, l1?.FullName, l1?.Email,
                e.L2ManagerId, e.Role);
        })
        .OrderBy(e => e.FullName)
        .ToList();

    return Results.Ok(liveResult);
});

// ======================== INTERNAL SERVICE ENDPOINTS ========================

app.MapGet("/internal/users/{id:guid}", async (Guid id, OrgDbContext db, CancellationToken ct) =>
{
    var emp = await db.Employees.Include(e => e.Department).FirstOrDefaultAsync(e => e.Id == id && e.IsActive, ct);
    if (emp is null) return Results.NotFound();

    var l1 = emp.L1ManagerId.HasValue
        ? await db.Employees.FirstOrDefaultAsync(e => e.Id == emp.L1ManagerId.Value, ct)
        : null;

    return Results.Ok(new EmployeeSummaryDto(
        emp.Id, emp.EmployeeCode, emp.FullName, emp.Email, emp.Designation,
        emp.DepartmentId, emp.Department?.Name ?? "", emp.L1ManagerId, l1?.FullName, l1?.Email,
        emp.L2ManagerId, emp.Role));
});

app.MapGet("/internal/cycles/{cycleId:guid}", async (Guid cycleId, OrgDbContext db, CancellationToken ct) =>
{
    var c = await db.AppraisalCycles.Include(x => x.Snapshots).FirstOrDefaultAsync(x => x.Id == cycleId, ct);
    if (c is null) return Results.NotFound();

    return Results.Ok(new CycleDto(
        c.Id, c.Name, c.FiscalYear, c.Status.ToString(),
        c.GoalSettingStart, c.GoalSettingEnd, c.MinKras, c.MaxKras,
        c.Snapshots.Count, c.CreatedAtUtc, c.ActivatedAtUtc));
});

app.MapGet("/internal/reporting/can-manage/{managerId:guid}/{employeeId:guid}", async (
    Guid managerId,
    Guid employeeId,
    Guid? cycleId,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (managerId == employeeId)
        return Results.Ok(new CanManageResponse(false, "Self"));

    if (cycleId.HasValue)
    {
        var snap = await db.CycleEmployeeSnapshots
            .FirstOrDefaultAsync(s => s.CycleId == cycleId.Value && s.EmployeeId == employeeId, ct);
        if (snap is not null)
        {
            if (snap.L1ManagerId == managerId) return Results.Ok(new CanManageResponse(true, "L1"));
            if (snap.L2ManagerId == managerId) return Results.Ok(new CanManageResponse(true, "L2"));
            return Results.Ok(new CanManageResponse(false, "None"));
        }
    }

    var emp = await db.Employees.FirstOrDefaultAsync(e => e.Id == employeeId && e.IsActive, ct);
    if (emp is null) return Results.Ok(new CanManageResponse(false, "None"));

    if (emp.L1ManagerId == managerId) return Results.Ok(new CanManageResponse(true, "L1"));
    if (emp.L2ManagerId == managerId) return Results.Ok(new CanManageResponse(true, "L2"));
    return Results.Ok(new CanManageResponse(false, "None"));
});

app.MapGet("/internal/reporting/tree/{managerId:guid}", async (
    Guid managerId,
    Guid? cycleId,
    bool includeAllForHr,
    OrgDbContext db,
    CancellationToken ct) =>
{
    var employees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
    var empLookup = employees.ToDictionary(e => e.Id);

    if (cycleId.HasValue)
    {
        var snaps = await db.CycleEmployeeSnapshots.Where(s => s.CycleId == cycleId.Value).ToListAsync(ct);
        if (snaps.Count > 0)
        {
            var matched = includeAllForHr
                ? snaps
                : snaps.Where(s => s.L1ManagerId == managerId || s.L2ManagerId == managerId);

            return Results.Ok(matched
                .Where(s => empLookup.ContainsKey(s.EmployeeId))
                .Select(s =>
                {
                    var e = empLookup[s.EmployeeId];
                    var l1 = s.L1ManagerId.HasValue && empLookup.TryGetValue(s.L1ManagerId.Value, out var mgr) ? mgr : null;
                    return new EmployeeSummaryDto(
                        e.Id, e.EmployeeCode, e.FullName, e.Email, s.Designation,
                        s.DepartmentId, s.DepartmentName, s.L1ManagerId, l1?.FullName, l1?.Email,
                        s.L2ManagerId, e.Role);
                })
                .ToList());
        }
    }

    var liveMatched = includeAllForHr
        ? employees
        : employees.Where(e => e.L1ManagerId == managerId || e.L2ManagerId == managerId);

    return Results.Ok(liveMatched
        .Select(e =>
        {
            var l1 = e.L1ManagerId.HasValue && empLookup.TryGetValue(e.L1ManagerId.Value, out var mgr) ? mgr : null;
            return new EmployeeSummaryDto(
                e.Id, e.EmployeeCode, e.FullName, e.Email, e.Designation,
                e.DepartmentId, e.Department?.Name ?? "", e.L1ManagerId, l1?.FullName, l1?.Email,
                e.L2ManagerId, e.Role);
        })
        .ToList());
});

app.Run();

public partial class Program { }
