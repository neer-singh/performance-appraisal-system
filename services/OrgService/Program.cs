using Contracts.Security;

using FluentValidation;
using FluentValidation.Results;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Primitives;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;
using OrgService.Middleware;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
string? internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
{
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");
}

if (!builder.Environment.IsDevelopment() &&
    string.Equals(internalSecret, "dev-gateway-secret-change-in-prod", StringComparison.OrdinalIgnoreCase))
{
    throw new InvalidOperationException("The default development internal gateway secret is not permitted outside Development.");
}

builder.Services.AddDbContext<OrgDbContext>((sp, options) =>
{
    IConfiguration cfg = sp.GetRequiredService<IConfiguration>();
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

WebApplication app = builder.Build();

using (IServiceScope scope = app.Services.CreateScope())
{
    OrgDbContext db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
    if (!app.Configuration.GetValue<bool>("UseInMemoryDb"))
    {
        await db.Database.EnsureCreatedAsync();
    }
    if (app.Configuration.GetValue<bool>("DemoSeed:Enabled"))
    {
        await OrgSeedData.SeedAsync(db);
    }
}

app.UseMiddleware<InternalGatewayMiddleware>();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "OrgService" }));

static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out StringValues val) && Guid.TryParse(val.ToString(), out Guid id)
        ? id
        : null;

static bool HasRole(HttpContext ctx, string role)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserRoles, out StringValues val))
    {
        return false;
    }

    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Any(r => string.Equals(r, role, StringComparison.OrdinalIgnoreCase));
}

static (bool canManage, string relationship) CheckHierarchy(
    Guid managerId,
    Guid employeeId,
    IReadOnlyDictionary<Guid, (Guid? L1, Guid? L2)> map)
{
    if (managerId == employeeId)
    {
        return (false, "Self");
    }

    if (!map.TryGetValue(employeeId, out (Guid? L1, Guid? L2) direct))
    {
        return (false, "None");
    }

    if (direct.L1 == managerId)
    {
        return (true, "L1");
    }

    if (direct.L2 == managerId)
    {
        return (true, "L2");
    }

    // Walk up arbitrary manager-under-manager chain with cycle protection
    var visited = new HashSet<Guid> { employeeId };
    Guid? current = direct.L1;
    int depth = 1;
    while (current.HasValue && visited.Add(current.Value))
    {
        if (current.Value == managerId)
        {
            return (true, depth == 1 ? "L1" : $"L{depth}");
        }
        current = map.TryGetValue(current.Value, out (Guid? L1, Guid? L2) parent) ? parent.L1 : null;
        depth++;
    }

    return (false, "None");
}

static EmployeeSummaryDto ToDto(Employee e, IReadOnlyDictionary<Guid, Employee> lookup)
{
    Employee? l1 = e.L1ManagerId.HasValue && lookup.TryGetValue(e.L1ManagerId.Value, out Employee? m1) ? m1 : null;
    Employee? l2 = e.L2ManagerId.HasValue && lookup.TryGetValue(e.L2ManagerId.Value, out Employee? m2) ? m2 : null;
    return new EmployeeSummaryDto(
        e.Id, e.EmployeeCode, e.FullName, e.Email, e.Designation,
        e.DepartmentId, e.Department?.Name ?? "",
        e.L1ManagerId, l1?.FullName, l1?.Email,
        e.L2ManagerId, l2?.FullName,
        e.Role, e.IsActive);
}

app.MapGet("/api/org/users-switcher", async (OrgDbContext db, CancellationToken ct) =>
{
    List<Employee> users = await db.Employees
        .Include(e => e.Department)
        .Where(e => e.IsActive)
        .OrderBy(e => e.EmployeeCode)
        .ToListAsync(ct);

    var lookup = users.ToDictionary(e => e.Id);
    return Results.Ok(users.Select(e => ToDto(e, lookup)).ToList());
});

app.MapGet("/api/org/me", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    List<Employee> users = await db.Employees.Include(e => e.Department).ToListAsync(ct);
    var lookup = users.ToDictionary(e => e.Id);
    if (!lookup.TryGetValue(actorId.Value, out Employee? emp))
    {
        return Results.NotFound();
    }

    return Results.Ok(ToDto(emp, lookup));
});

app.MapGet("/api/org/departments", async (OrgDbContext db, CancellationToken ct) =>
{
    List<DepartmentDto> depts = await db.Departments
        .OrderBy(d => d.Name)
        .Select(d => new DepartmentDto(d.Id, d.Name, d.Code))
        .ToListAsync(ct);
    return Results.Ok(depts);
});

app.MapGet("/api/org/cycles", async (OrgDbContext db, CancellationToken ct) =>
{
    List<CycleDto> cycles = await db.AppraisalCycles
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
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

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
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    AppraisalCycle? cycle = await db.AppraisalCycles.Include(c => c.Snapshots).FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null)
    {
        return Results.NotFound();
    }

    if (cycle.Status == CycleStatus.Closed)
    {
        return Results.Conflict(new { error = "Closed cycles cannot be reactivated." });
    }

    cycle.Status = CycleStatus.Active;
    cycle.ActivatedAtUtc ??= DateTime.UtcNow;

    if (cycle.Snapshots.Count == 0)
    {
        List<Employee> activeEmployees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
        IEnumerable<CycleEmployeeSnapshot> snapshots = activeEmployees.Select(e => new CycleEmployeeSnapshot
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

    int snapshotCount = await db.CycleEmployeeSnapshots.CountAsync(s => s.CycleId == cycle.Id, ct);
    return Results.Ok(new CycleDto(
        cycle.Id, cycle.Name, cycle.FiscalYear, cycle.Status.ToString(),
        cycle.GoalSettingStart, cycle.GoalSettingEnd, cycle.MinKras, cycle.MaxKras,
        snapshotCount, cycle.CreatedAtUtc, cycle.ActivatedAtUtc));
});

// ======================== ADMIN PORTAL USER & HIERARCHY ENDPOINTS ========================

app.MapGet("/api/org/admin/users", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    List<Employee> users = await db.Employees.Include(e => e.Department).OrderBy(e => e.EmployeeCode).ToListAsync(ct);
    var lookup = users.ToDictionary(e => e.Id);
    return Results.Ok(users.Select(e => ToDto(e, lookup)).ToList());
});

app.MapPost("/api/org/admin/users", async (
    HttpContext ctx,
    CreateUserRequest request,
    IValidator<CreateUserRequest> validator,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    Department? dept = await db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId, ct);
    if (dept is null)
    {
        return Results.BadRequest(new { error = "Invalid department." });
    }

    string employeeCode = request.EmployeeCode.Trim().ToUpperInvariant();
    string email = request.Email.Trim().ToLowerInvariant();
    if (await db.Employees.AnyAsync(e => e.EmployeeCode.ToUpper() == employeeCode, ct))
    {
        return Results.Conflict(new { error = "Employee code is already in use." });
    }

    if (await db.Employees.AnyAsync(e => e.Email.ToLower() == email, ct))
    {
        return Results.Conflict(new { error = "Email address is already in use." });
    }

    Guid? l2ManagerId = null;
    if (request.L1ManagerId.HasValue)
    {
        Employee? l1 = await db.Employees.FirstOrDefaultAsync(e => e.Id == request.L1ManagerId.Value && e.IsActive, ct);
        if (l1 is null)
        {
            return Results.BadRequest(new { error = "Selected manager not found." });
        }

        if (string.Equals(l1.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
        {
            return Results.BadRequest(new { error = "An Employee cannot be assigned as a Manager." });
        }

        l2ManagerId = l1.L1ManagerId;
    }
    else if (string.Equals(request.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
    {
        return Results.BadRequest(new { error = "Every Employee must have an assigned Manager." });
    }

    var emp = new Employee
    {
        Id = Guid.NewGuid(),
        EmployeeCode = employeeCode,
        FullName = request.FullName.Trim(),
        Email = email,
        Designation = request.Designation.Trim(),
        DepartmentId = request.DepartmentId,
        L1ManagerId = request.L1ManagerId,
        L2ManagerId = l2ManagerId,
        Role = request.Role,
        IsActive = true
    };

    db.Employees.Add(emp);

    List<AppraisalCycle> activeCycles = await db.AppraisalCycles.Where(c => c.Status == CycleStatus.Active).ToListAsync(ct);
    foreach (AppraisalCycle? cycle in activeCycles)
    {
        db.CycleEmployeeSnapshots.Add(new CycleEmployeeSnapshot
        {
            Id = Guid.NewGuid(),
            CycleId = cycle.Id,
            EmployeeId = emp.Id,
            DepartmentId = emp.DepartmentId,
            DepartmentName = dept.Name,
            L1ManagerId = emp.L1ManagerId,
            L2ManagerId = emp.L2ManagerId,
            Designation = emp.Designation,
            SnapshotAtUtc = DateTime.UtcNow
        });
    }

    try
    {
        await db.SaveChangesAsync(ct);
    }
    catch (DbUpdateException ex) when
        (ex.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation })
    {
        return Results.Conflict(new { error = "Employee code or email address is already in use." });
    }

    Dictionary<Guid, Employee> allUsers = await db.Employees.Include(e => e.Department).ToDictionaryAsync(e => e.Id, ct);
    return Results.Created($"/api/org/admin/users/{emp.Id}", ToDto(allUsers[emp.Id], allUsers));
});

app.MapPut("/api/org/admin/users/{id:guid}", async (
    Guid id,
    HttpContext ctx,
    UpdateUserRequest request,
    IValidator<UpdateUserRequest> validator,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    if (request.L1ManagerId == id)
    {
        return Results.BadRequest(new { error = "An employee or manager cannot report to themselves." });
    }

    Employee? emp = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct);
    if (emp is null)
    {
        return Results.NotFound();
    }

    Department? dept = await db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId, ct);
    if (dept is null)
    {
        return Results.BadRequest(new { error = "Invalid department." });
    }

    List<Employee> allEmployees = await db.Employees.ToListAsync(ct);
    var empMap = allEmployees.ToDictionary(e => e.Id);

    if (string.Equals(request.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
    {
        if (!request.L1ManagerId.HasValue)
        {
            return Results.BadRequest(new { error = "Every Employee must have an assigned Manager." });
        }

        if (allEmployees.Any(e => e.L1ManagerId == id && e.IsActive))
        {
            return Results.BadRequest(new { error = "Reassign direct reports before changing a Manager to Employee." });
        }
    }
    else if (!request.IsActive && allEmployees.Any(e => e.L1ManagerId == id && e.IsActive))
    {
        return Results.BadRequest(new { error = "Reassign direct reports before deactivating a Manager." });
    }

    // Validate manager role + prevent circular reporting loop
    if (request.L1ManagerId.HasValue)
    {
        if (!empMap.TryGetValue(request.L1ManagerId.Value, out Employee? selectedMgr) || !selectedMgr.IsActive)
        {
            return Results.BadRequest(new { error = "Selected manager not found." });
        }

        if (string.Equals(selectedMgr.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
        {
            return Results.BadRequest(new { error = "An Employee cannot be assigned as a Manager." });
        }

        Guid? cursor = request.L1ManagerId;
        var visited = new HashSet<Guid> { id };
        while (cursor.HasValue)
        {
            if (!visited.Add(cursor.Value))
            {
                return Results.BadRequest(new { error = "Circular manager reporting hierarchy is not allowed." });
            }

            cursor = empMap.TryGetValue(cursor.Value, out Employee? mgr) ? mgr.L1ManagerId : null;
        }
    }

    emp.FullName = request.FullName.Trim();
    emp.Designation = request.Designation.Trim();
    emp.DepartmentId = request.DepartmentId;
    emp.L1ManagerId = request.L1ManagerId;
    emp.L2ManagerId = request.L1ManagerId.HasValue && empMap.TryGetValue(request.L1ManagerId.Value, out Employee? l1Mgr)
        ? l1Mgr.L1ManagerId
        : null;
    emp.Role = request.Role;
    emp.IsActive = request.IsActive;

    // Recompute L2ManagerId for direct reports of this user
    foreach (Employee? report in allEmployees.Where(e => e.L1ManagerId == emp.Id))
    {
        report.L2ManagerId = emp.L1ManagerId;
    }

    // Sync active cycle snapshots so reporting changes reflect cleanly in pilot mode
    List<Guid> activeCycleIds = await db.AppraisalCycles
        .Where(c => c.Status == CycleStatus.Active)
        .Select(c => c.Id)
        .ToListAsync(ct);

    if (activeCycleIds.Count > 0)
    {
        List<CycleEmployeeSnapshot> snaps = await db.CycleEmployeeSnapshots
            .Where(s => activeCycleIds.Contains(s.CycleId))
            .ToListAsync(ct);

        foreach (CycleEmployeeSnapshot? s in snaps.Where(s => s.EmployeeId == emp.Id))
        {
            s.DepartmentId = emp.DepartmentId;
            s.DepartmentName = dept.Name;
            s.Designation = emp.Designation;
            s.L1ManagerId = emp.L1ManagerId;
            s.L2ManagerId = emp.L2ManagerId;
        }
        foreach (CycleEmployeeSnapshot? s in snaps.Where(s => s.L1ManagerId == emp.Id))
        {
            s.L2ManagerId = emp.L1ManagerId;
        }
    }

    await db.SaveChangesAsync(ct);
    Dictionary<Guid, Employee> refreshedLookup = await db.Employees.Include(e => e.Department).ToDictionaryAsync(e => e.Id, ct);
    return Results.Ok(ToDto(refreshedLookup[emp.Id], refreshedLookup));
});

app.MapGet("/api/org/team", async (Guid? cycleId, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    bool isAdmin = HasRole(ctx, AppRoles.Admin);
    bool isManager = HasRole(ctx, AppRoles.Manager);
    if (!isAdmin && !isManager)
    {
        return Results.Json(new { error = "Manager or Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    Guid? targetCycleId = cycleId ?? await db.AppraisalCycles
        .Where(c => c.Status == CycleStatus.Active)
        .Select(c => (Guid?)c.Id)
        .FirstOrDefaultAsync(ct);

    List<Employee> employees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
    var empLookup = employees.ToDictionary(e => e.Id);

    Dictionary<Guid, (Guid? L1, Guid? L2)> hierarchyMap;
    if (targetCycleId.HasValue)
    {
        List<CycleEmployeeSnapshot> snaps = await db.CycleEmployeeSnapshots.Where(s => s.CycleId == targetCycleId.Value).ToListAsync(ct);
        hierarchyMap = snaps.Count > 0
            ? snaps.ToDictionary(s => s.EmployeeId, s => (s.L1ManagerId, s.L2ManagerId))
            : employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
    }
    else
    {
        hierarchyMap = employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
    }

    IEnumerable<Employee> matched = employees.Where(e =>
        e.Id != actorId.Value &&
        (isAdmin || CheckHierarchy(actorId.Value, e.Id, hierarchyMap).canManage));

    return Results.Ok(matched.Select(e => ToDto(e, empLookup)).OrderBy(e => e.FullName).ToList());
});

// ======================== INTERNAL SERVICE ENDPOINTS ========================

app.MapGet("/internal/users/{id:guid}", async (Guid id, OrgDbContext db, CancellationToken ct) =>
{
    List<Employee> users = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
    var lookup = users.ToDictionary(e => e.Id);
    if (!lookup.TryGetValue(id, out Employee? emp))
    {
        return Results.NotFound();
    }

    return Results.Ok(ToDto(emp, lookup));
});

app.MapGet("/internal/departments/{id:guid}", async (Guid id, OrgDbContext db, CancellationToken ct) =>
{
    DepartmentDto? department = await db.Departments
        .Where(d => d.Id == id)
        .Select(d => new DepartmentDto(d.Id, d.Name, d.Code))
        .FirstOrDefaultAsync(ct);
    return department is null ? Results.NotFound() : Results.Ok(department);
});

app.MapGet("/internal/cycles/{cycleId:guid}", async (Guid cycleId, OrgDbContext db, CancellationToken ct) =>
{
    AppraisalCycle? c = await db.AppraisalCycles.Include(x => x.Snapshots).FirstOrDefaultAsync(x => x.Id == cycleId, ct);
    if (c is null)
    {
        return Results.NotFound();
    }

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
    List<Employee> employees = await db.Employees.Where(e => e.IsActive).ToListAsync(ct);
    Employee? actor = employees.FirstOrDefault(e => e.Id == managerId);
    if (actor is null || string.Equals(actor.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
    {
        return Results.Ok(new CanManageResponse(false, "None"));
    }

    Dictionary<Guid, (Guid? L1, Guid? L2)> map;

    if (cycleId.HasValue)
    {
        List<CycleEmployeeSnapshot> snaps = await db.CycleEmployeeSnapshots.Where(s => s.CycleId == cycleId.Value).ToListAsync(ct);
        map = snaps.Count > 0
            ? snaps.ToDictionary(s => s.EmployeeId, s => (s.L1ManagerId, s.L2ManagerId))
            : employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
    }
    else
    {
        map = employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
    }

    (bool canManage, string? rel) = CheckHierarchy(managerId, employeeId, map);
    return Results.Ok(new CanManageResponse(canManage, rel));
});

app.MapGet("/internal/reporting/tree/{managerId:guid}", async (
    Guid managerId,
    Guid? cycleId,
    bool includeAllForAdmin,
    OrgDbContext db,
    CancellationToken ct) =>
{
    List<Employee> employees = await db.Employees.Include(e => e.Department).Where(e => e.IsActive).ToListAsync(ct);
    var empLookup = employees.ToDictionary(e => e.Id);

    if (!includeAllForAdmin &&
        (!empLookup.TryGetValue(managerId, out Employee? actor) || string.Equals(actor.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase)))
    {
        return Results.Ok(new List<EmployeeSummaryDto>());
    }

    Dictionary<Guid, (Guid? L1, Guid? L2)> map;
    Dictionary<Guid, CycleEmployeeSnapshot>? snapLookup = null;

    if (cycleId.HasValue)
    {
        List<CycleEmployeeSnapshot> snaps = await db.CycleEmployeeSnapshots.Where(s => s.CycleId == cycleId.Value).ToListAsync(ct);
        if (snaps.Count > 0)
        {
            snapLookup = snaps.ToDictionary(s => s.EmployeeId);
            map = snaps.ToDictionary(s => s.EmployeeId, s => (s.L1ManagerId, s.L2ManagerId));
        }
        else
        {
            map = employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
        }
    }
    else
    {
        map = employees.ToDictionary(e => e.Id, e => (e.L1ManagerId, e.L2ManagerId));
    }

    IEnumerable<Employee> matched = employees.Where(e =>
        includeAllForAdmin || CheckHierarchy(managerId, e.Id, map).canManage);

    return Results.Ok(matched.Select(e =>
    {
        if (snapLookup != null && snapLookup.TryGetValue(e.Id, out CycleEmployeeSnapshot? s))
        {
            Employee? l1 = s.L1ManagerId.HasValue && empLookup.TryGetValue(s.L1ManagerId.Value, out Employee? m1) ? m1 : null;
            Employee? l2 = s.L2ManagerId.HasValue && empLookup.TryGetValue(s.L2ManagerId.Value, out Employee? m2) ? m2 : null;
            return new EmployeeSummaryDto(
                e.Id, e.EmployeeCode, e.FullName, e.Email, s.Designation,
                s.DepartmentId, s.DepartmentName, s.L1ManagerId, l1?.FullName, l1?.Email,
                s.L2ManagerId, l2?.FullName, e.Role, e.IsActive);
        }
        return ToDto(e, empLookup);
    }).ToList());
});

app.Run();

public partial class Program { }
