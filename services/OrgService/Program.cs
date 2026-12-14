using Contracts.Security;

using FluentValidation;
using FluentValidation.Results;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Primitives;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Directory;
using OrgService.Domain;
using OrgService.Middleware;
using OrgService.Services;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
string? internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
{
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");
}

if (!builder.Environment.IsDevelopment() &&
    (internalSecret.Length < 32 ||
     string.Equals(internalSecret, "dev-gateway-secret-change-in-prod", StringComparison.OrdinalIgnoreCase) ||
     internalSecret.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase)))
{
    throw new InvalidOperationException("A non-default InternalGateway:Secret of at least 32 characters is required outside Development.");
}

bool demoSeedEnabled = builder.Configuration.GetValue<bool>("DemoSeed:Enabled");
string? demoAdminEmail = builder.Configuration["DemoSeed:AdminEmail"]?.Trim();
string? demoAdminName = builder.Configuration["DemoSeed:AdminName"]?.Trim();
if (!builder.Environment.IsDevelopment() &&
    demoSeedEnabled &&
    (string.IsNullOrWhiteSpace(demoAdminEmail) ||
     demoAdminEmail.Length > 254 ||
     !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(demoAdminEmail) ||
     (!string.IsNullOrWhiteSpace(demoAdminName) &&
      (demoAdminName.Length > 100 || demoAdminName.Any(char.IsControl)))))
{
    throw new InvalidOperationException("DemoSeed:AdminEmail must be valid and DemoSeed:AdminName must be at most 100 characters when production demo seeding is enabled.");
}

builder.Services.AddDbContext<OrgDbContext>((sp, options) =>
{
    IConfiguration cfg = sp.GetRequiredService<IConfiguration>();
    if (cfg.GetValue<bool>("UseInMemoryDb"))
    {
        options.UseInMemoryDatabase(cfg["InMemoryDbName"] ?? "org_test_db");
    }
    else
    {
        options.UseNpgsql(cfg.GetConnectionString("OrgDb"));
    }
});

builder.Services.AddValidatorsFromAssemblyContaining<CreateCycleValidator>();
builder.Services.AddScoped<AccessRequestService>();
builder.Services.AddScoped<AuthSessionService>();
builder.Services.Configure<DirectorySyncOptions>(builder.Configuration.GetSection(DirectorySyncOptions.SectionName));
builder.Services.AddHttpClient<IDirectoryProvider, GraphDirectoryProvider>(client => client.Timeout = TimeSpan.FromSeconds(60));
builder.Services.AddScoped<DirectorySyncService>();
builder.Services.AddHostedService<DirectorySyncScheduler>();

WebApplication app = builder.Build();

using (IServiceScope scope = app.Services.CreateScope())
{
    OrgDbContext db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
    if (!app.Configuration.GetValue<bool>("UseInMemoryDb"))
    {
        await db.Database.EnsureCreatedAsync();
        if (db.Database.IsNpgsql())
        {
            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS access_requests (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "Email" character varying(200) NOT NULL,
                    "FullName" character varying(150) NOT NULL,
                    "RequestedRole" character varying(32) NOT NULL,
                    "Reason" character varying(500) NOT NULL,
                    "Status" character varying(32) NOT NULL,
                    "SubmittedAtUtc" timestamp with time zone NOT NULL,
                    "ReviewedAtUtc" timestamp with time zone NULL,
                    "ReviewerId" uuid NULL,
                    "AssignedRole" character varying(32) NULL,
                    "DecisionNote" character varying(500) NULL
                );
                CREATE INDEX IF NOT EXISTS "IX_access_requests_Email_SubmittedAtUtc" ON access_requests ("Email", "SubmittedAtUtc");
                CREATE INDEX IF NOT EXISTS "IX_access_requests_Status_SubmittedAtUtc" ON access_requests ("Status", "SubmittedAtUtc");
                CREATE UNIQUE INDEX IF NOT EXISTS "UX_access_requests_PendingEmail" ON access_requests ("Email") WHERE "Status" = 'Pending';
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "DeletedAtUtc" timestamp with time zone NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "DeletedBy" uuid NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "DeleteReason" character varying(500) NULL;
                CREATE TABLE IF NOT EXISTS cycle_events (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "CycleId" uuid NOT NULL,
                    "Action" character varying(16) NOT NULL,
                    "ActorId" uuid NULL,
                    "Reason" character varying(500) NULL,
                    "AtUtc" timestamp with time zone NOT NULL
                );
                CREATE TABLE IF NOT EXISTS auth_sessions (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "FamilyId" uuid NOT NULL,
                    "UserId" uuid NOT NULL,
                    "Email" character varying(200) NOT NULL,
                    "FullName" character varying(150) NOT NULL,
                    "Role" character varying(32) NOT NULL,
                    "RefreshTokenHash" character varying(64) NOT NULL,
                    "IssuedAtUtc" timestamp with time zone NOT NULL,
                    "LastActivityUtc" timestamp with time zone NOT NULL,
                    "IdleExpiresAtUtc" timestamp with time zone NOT NULL,
                    "AbsoluteExpiresAtUtc" timestamp with time zone NOT NULL,
                    "RevokedAtUtc" timestamp with time zone NULL,
                    "RevocationReason" character varying(100) NULL,
                    "ReplacedByHash" character varying(64) NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "IX_auth_sessions_RefreshTokenHash" ON auth_sessions ("RefreshTokenHash");
                CREATE INDEX IF NOT EXISTS "IX_auth_sessions_FamilyId_RevokedAtUtc" ON auth_sessions ("FamilyId", "RevokedAtUtc");
                CREATE INDEX IF NOT EXISTS "IX_auth_sessions_UserId_RevokedAtUtc" ON auth_sessions ("UserId", "RevokedAtUtc");
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "EntraObjectId" character varying(64) NULL;
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "DirectorySource" character varying(16) NOT NULL DEFAULT 'Manual';
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "LastSyncedAtUtc" timestamp with time zone NULL;
                CREATE UNIQUE INDEX IF NOT EXISTS "IX_employees_EntraObjectId" ON employees ("EntraObjectId") WHERE "EntraObjectId" IS NOT NULL;
                CREATE TABLE IF NOT EXISTS directory_sync_runs (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "StartedAtUtc" timestamp with time zone NOT NULL,
                    "FinishedAtUtc" timestamp with time zone NULL,
                    "TriggeredById" uuid NULL,
                    "Mode" character varying(16) NOT NULL,
                    "Status" character varying(16) NOT NULL,
                    "Created" integer NOT NULL,
                    "Updated" integer NOT NULL,
                    "Deactivated" integer NOT NULL,
                    "Skipped" integer NOT NULL,
                    "MissingManagers" integer NOT NULL,
                    "Error" character varying(1000) NULL
                );
                CREATE INDEX IF NOT EXISTS "IX_directory_sync_runs_StartedAtUtc" ON directory_sync_runs ("StartedAtUtc");
                """);
        }
    }
    if (demoSeedEnabled)
    {
        await OrgSeedData.SeedAsync(db, adminEmail: demoAdminEmail, adminName: demoAdminName);
    }
}

app.UseMiddleware<InternalGatewayMiddleware>();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "OrgService" }));

bool devAuthEnabled = app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("DevAuth:Enabled");
static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out StringValues val) && Guid.TryParse(val.ToString(), out Guid id)
        ? id
        : null;

static string? GetHeaderValue(HttpContext ctx, string headerName) =>
    ctx.Request.Headers.TryGetValue(headerName, out StringValues val) && !string.IsNullOrWhiteSpace(val.ToString())
        ? val.ToString()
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
    if (!devAuthEnabled)
    {
        return Results.NotFound();
    }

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

// Type-to-search people picker for any signed-in user. Omits email and employee code.
// reportsOnly limits to the caller's direct and skip-level reports (Admin: everyone).
app.MapGet("/api/org/directory", async (string? q, bool? reportsOnly, bool? managersOnly, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IQueryable<Employee> query = db.Employees.Where(e => e.IsActive);
    if (reportsOnly == true)
    {
        query = query.Where(e => e.Id != actorId);
        bool isAdmin = await db.Employees.AnyAsync(e => e.Id == actorId && e.Role == AppRoles.Admin, ct);
        if (!isAdmin)
        {
            query = query.Where(e => e.L1ManagerId == actorId || e.L2ManagerId == actorId);
        }
    }

    if (managersOnly == true)
    {
        query = query.Where(e => e.Role == AppRoles.Manager || e.Role == AppRoles.Admin);
    }

    string term = q?.Trim().ToLower() ?? string.Empty;
    if (term.Length > 0)
    {
        query = query.Where(e => e.FullName.ToLower().Contains(term));
    }

    var people = await query
        .OrderBy(e => e.FullName)
        .Take(20)
        .Select(e => new { e.Id, e.FullName, e.Designation, DepartmentName = e.Department!.Name })
        .ToListAsync(ct);
    return Results.Ok(people);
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

    string name = request.Name.Trim();
    if (await db.AppraisalCycles.AnyAsync(c => c.Name.ToLower() == name.ToLower(), ct))
    {
        return Results.Conflict(new { error = "A cycle with this name already exists." });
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

app.MapPut("/api/org/cycles/{id:guid}", async (
    Guid id,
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

    ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    AppraisalCycle? cycle = await db.AppraisalCycles.FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null)
    {
        return Results.NotFound();
    }

    if (cycle.Status == CycleStatus.Closed)
    {
        return Results.Conflict(new { error = "Closed cycles cannot be edited." });
    }

    string name = request.Name.Trim();
    if (await db.AppraisalCycles.AnyAsync(c => c.Id != id && c.Name.ToLower() == name.ToLower(), ct))
    {
        return Results.Conflict(new { error = "A cycle with this name already exists." });
    }

    cycle.Name = request.Name.Trim();
    cycle.FiscalYear = request.FiscalYear.Trim();
    cycle.GoalSettingStart = request.GoalSettingStart;
    cycle.GoalSettingEnd = request.GoalSettingEnd;
    await db.SaveChangesAsync(ct);
    app.Logger.LogInformation("Cycle {CycleId} edited by {ActorId}", cycle.Id, GetActorId(ctx));
    return Results.NoContent();
});

app.MapDelete("/api/org/cycles/{id:guid}", async (
    Guid id,
    string? reason,
    HttpContext ctx,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    string why = reason?.Trim() ?? string.Empty;
    if (why.Length is < 5 or > 500)
    {
        return Results.BadRequest(new { error = "Give a reason of 5 to 500 characters." });
    }

    AppraisalCycle? cycle = await db.AppraisalCycles.FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null)
    {
        return Results.NotFound();
    }

    if (cycle.Status != CycleStatus.Draft)
    {
        return Results.Conflict(new { error = "Only draft cycles can be deleted." });
    }

    cycle.DeletedAtUtc = DateTime.UtcNow;
    cycle.DeletedBy = GetActorId(ctx);
    cycle.DeleteReason = why;
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

app.MapPost("/api/org/cycles/{id:guid}/close", async (
    Guid id, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    AppraisalCycle? cycle = await db.AppraisalCycles.FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null)
    {
        return Results.NotFound();
    }

    if (cycle.Status != CycleStatus.Active)
    {
        return Results.Conflict(new { error = "Only active cycles can be closed." });
    }

    cycle.Status = CycleStatus.Closed;
    db.CycleEvents.Add(new CycleEvent { Id = Guid.NewGuid(), CycleId = id, Action = "Closed", ActorId = GetActorId(ctx) });
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

app.MapPost("/api/org/cycles/{id:guid}/reopen", async (
    Guid id, string? reason, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    string why = reason?.Trim() ?? string.Empty;
    if (why.Length is < 5 or > 500)
    {
        return Results.BadRequest(new { error = "Give a reason of 5 to 500 characters." });
    }

    AppraisalCycle? cycle = await db.AppraisalCycles.FirstOrDefaultAsync(c => c.Id == id, ct);
    if (cycle is null)
    {
        return Results.NotFound();
    }

    if (cycle.Status != CycleStatus.Closed)
    {
        return Results.Conflict(new { error = "Only closed cycles can be reopened." });
    }

    if (await db.AppraisalCycles.AnyAsync(c => c.Status == CycleStatus.Active, ct))
    {
        return Results.Conflict(new { error = "Another cycle is already active. Close it first." });
    }

    cycle.Status = CycleStatus.Active;
    db.CycleEvents.Add(new CycleEvent { Id = Guid.NewGuid(), CycleId = id, Action = "Reopened", ActorId = GetActorId(ctx), Reason = why });
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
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

    // One cycle runs at a time; two would split people's goals and reviews between them.
    if (await db.AppraisalCycles.AnyAsync(c => c.Id != id && c.Status == CycleStatus.Active, ct))
    {
        return Results.Conflict(new { error = "Another cycle is already active. Close it first." });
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
    if (await db.Employees.AnyAsync(e => e.EmployeeCode.ToUpper() == employeeCode.ToUpperInvariant(), ct))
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

    if (id == GetActorId(ctx) && emp.Role == AppRoles.Admin &&
        (!request.IsActive || !string.Equals(request.Role, AppRoles.Admin, StringComparison.OrdinalIgnoreCase)))
    {
        return Results.BadRequest(new { error = "You cannot deactivate yourself or remove your own Admin role." });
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

// ======================== SELF-SERVICE ACCESS REQUEST ENDPOINTS ========================

app.MapGet("/api/org/access-requests/me", async (
    HttpContext ctx,
    AccessRequestService accessRequestService,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    string? email = GetHeaderValue(ctx, InternalHeaders.UserEmail);
    bool isPending = HasRole(ctx, AppRoles.Pending);

    if (actorId is null && !(isPending && AccessRequestService.IsValidEmail(AccessRequestService.NormalizeEmail(email))))
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    string? name = GetHeaderValue(ctx, InternalHeaders.UserName);
    MyAccessStatusDto status = await accessRequestService.GetMyStatusAsync(actorId, email, name, ct);
    return Results.Ok(status);
});

app.MapPost("/api/org/access-requests", async (
    HttpContext ctx,
    CreateAccessRequest request,
    IValidator<CreateAccessRequest> validator,
    AccessRequestService accessRequestService,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    string? email = GetHeaderValue(ctx, InternalHeaders.UserEmail);
    bool isPending = HasRole(ctx, AppRoles.Pending);

    if (actorId is null && !(isPending && AccessRequestService.IsValidEmail(AccessRequestService.NormalizeEmail(email))))
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    string? name = GetHeaderValue(ctx, InternalHeaders.UserName);
    (IResult? error, AccessRequestDto? created) = await accessRequestService.SubmitAsync(email, name, request, ct);
    return error ?? Results.Created("/api/org/access-requests/me", created);
});

app.MapGet("/api/org/admin/access-requests", async (
    HttpContext ctx,
    AccessRequestService accessRequestService,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Admin role required." }, statusCode: StatusCodes.Status403Forbidden);
    }

    return Results.Ok(await accessRequestService.ListAllForAdminAsync(ct));
});

app.MapPost("/api/org/admin/access-requests/{id:guid}/review", async (
    Guid id,
    HttpContext ctx,
    ReviewAccessRequest request,
    IValidator<ReviewAccessRequest> validator,
    AccessRequestService accessRequestService,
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

    (IResult? error, AccessRequestDto? reviewed) = await accessRequestService.ReviewAsync(id, actorId.Value, request, ct);
    return error ?? Results.Ok(reviewed);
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

app.MapGet("/api/org/admin/directory-sync", async (
    HttpContext ctx,
    OrgDbContext db,
    Microsoft.Extensions.Options.IOptions<DirectorySyncOptions> syncOptions,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Forbidden" }, statusCode: StatusCodes.Status403Forbidden);
    }

    DirectorySyncOptions settings = syncOptions.Value;
    List<DirectorySyncRun> runs = await db.DirectorySyncRuns
        .OrderByDescending(r => r.StartedAtUtc)
        .Take(20)
        .ToListAsync(ct);
    int synced = await db.Employees.CountAsync(e => e.DirectorySource == DirectorySources.Entra, ct);
    return Results.Ok(new
    {
        settings.Enabled,
        settings.IsConfigured,
        settings.ScheduleEnabled,
        settings.AllowedEmailDomains,
        SyncedEmployees = synced,
        Runs = runs
    });
});

app.MapPost("/api/org/admin/directory-sync/runs", async (
    HttpContext ctx,
    RunDirectorySyncRequest request,
    DirectorySyncService sync,
    Microsoft.Extensions.Options.IOptions<DirectorySyncOptions> syncOptions,
    CancellationToken ct) =>
{
    if (!HasRole(ctx, AppRoles.Admin))
    {
        return Results.Json(new { error = "Forbidden" }, statusCode: StatusCodes.Status403Forbidden);
    }

    if (!string.Equals(request.Mode, DirectorySyncModes.DryRun, StringComparison.OrdinalIgnoreCase) &&
        !string.Equals(request.Mode, DirectorySyncModes.Apply, StringComparison.OrdinalIgnoreCase))
    {
        return Results.BadRequest(new { error = "Mode must be DryRun or Apply." });
    }

    if (!syncOptions.Value.Enabled || !syncOptions.Value.IsConfigured)
    {
        return Results.Conflict(new { error = "Directory sync is not enabled. IT must provide the Entra tenant, app registration and consent first." });
    }

    DirectorySyncReport report = await sync.RunAsync(request.Mode, request.AllowMissingManagers, GetActorId(ctx), ct);
    return report.Status switch
    {
        DirectorySyncStatuses.Failed => Results.Json(report, statusCode: StatusCodes.Status502BadGateway),
        DirectorySyncStatuses.Blocked => Results.Conflict(report),
        _ => Results.Ok(report)
    };
});

app.MapGet("/internal/users/by-entra-id", async (string objectId, string? email, OrgDbContext db, CancellationToken ct) =>
{
    string trimmedId = objectId.Trim();
    if (!Guid.TryParse(trimmedId, out _))
    {
        return Results.BadRequest(new { error = "A valid Entra object ID is required." });
    }

    Employee? employee = await db.Employees
        .FirstOrDefaultAsync(e => e.IsActive && e.EntraObjectId == trimmedId, ct);
    if (employee is null && !string.IsNullOrWhiteSpace(email))
    {
        // First Microsoft sign-in before any sync: link by email, once, to an unlinked active employee.
        string normalizedEmail = email.Trim().ToLowerInvariant();
        List<Employee> matches = await db.Employees
            .Where(e => e.IsActive && e.EntraObjectId == null && e.Email.ToLower() == normalizedEmail)
            .Take(2)
            .ToListAsync(ct);
        if (matches.Count == 1)
        {
            employee = matches[0];
            employee.EntraObjectId = trimmedId;
            await db.SaveChangesAsync(ct);
        }
    }

    return employee is null
        ? Results.NotFound()
        : Results.Ok(new { employee.Id, employee.FullName, employee.Email, employee.Role });
});

app.MapGet("/internal/users/by-email", async (string email, OrgDbContext db, CancellationToken ct) =>
{
    string normalizedEmail = email.Trim().ToLowerInvariant();
    if (normalizedEmail.Length > 254 ||
        !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(normalizedEmail))
    {
        return Results.BadRequest(new { error = "A valid email address is required." });
    }

    List<Employee> matches = await db.Employees
        .Where(e => e.IsActive && e.Email.ToLower() == normalizedEmail)
        .Take(2)
        .ToListAsync(ct);
    if (matches.Count != 1)
    {
        return Results.NotFound();
    }

    Employee employee = matches[0];
    return Results.Ok(new
    {
        employee.Id,
        employee.FullName,
        employee.Email,
        employee.Role
    });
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
    OrgDbContext db,
    CancellationToken ct,
    bool includeAllForAdmin = false) =>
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

// ======================== INTERNAL AUTH SESSION ENDPOINTS ========================

app.MapPost("/internal/auth/sessions", async (
    IssueAuthSessionRequest request,
    AuthSessionService sessionService,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Role))
    {
        return Results.BadRequest(new { error = "Email and role are required." });
    }

    IssuedAuthSessionDto issued = await sessionService.IssueAsync(request, ct);
    return Results.Ok(issued);
});

app.MapPost("/internal/auth/sessions/refresh", async (
    RotateAuthSessionRequest request,
    AuthSessionService sessionService,
    CancellationToken ct) =>
{
    (bool ok, string? error, IssuedAuthSessionDto? rotated) = await sessionService.RotateAsync(request, ct);
    return ok && rotated is not null
        ? Results.Ok(rotated)
        : Results.Json(new { error = error ?? "Invalid session." }, statusCode: StatusCodes.Status401Unauthorized);
});

app.MapPost("/internal/auth/sessions/revoke", async (
    RevokeAuthSessionRequest request,
    AuthSessionService sessionService,
    CancellationToken ct) =>
{
    RevokedSessionsDto result = await sessionService.RevokeAsync(request, ct);
    return Results.Ok(result);
});

app.MapGet("/internal/auth/sessions/{id:guid}/status", async (
    Guid id,
    AuthSessionService sessionService,
    CancellationToken ct) =>
{
    bool active = await sessionService.IsSessionActiveAsync(id, ct);
    return Results.Ok(new { active });
});

app.Run();

public partial class Program { }
