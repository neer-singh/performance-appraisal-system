using Contracts.Security;

using FluentValidation;
using FluentValidation.Results;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Primitives;

using OrgService;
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
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "DeletedAtUtc" timestamp with time zone NULL;
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "DeletedBy" uuid NULL;
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "DeleteReason" character varying(500) NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "DeletedBy" uuid NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "DeleteReason" character varying(500) NULL;
                -- Goals per person: 0 to 50 (cycles created with the old default of 8 move up).
                UPDATE appraisal_cycles SET "MaxKras" = 50 WHERE "MaxKras" = 8;
                CREATE TABLE IF NOT EXISTS user_permissions (
                    "EmployeeId" uuid NOT NULL,
                    "Key" character varying(64) NOT NULL,
                    PRIMARY KEY ("EmployeeId", "Key")
                );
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
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "Responsibility" character varying(80) NOT NULL DEFAULT '';
                ALTER TABLE employees ADD COLUMN IF NOT EXISTS "KeyResponsibilities" character varying(2000) NOT NULL DEFAULT '';
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "CycleType" character varying(16) NOT NULL DEFAULT 'FinalYear';
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "ReviewPeriodStart" date NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "ReviewPeriodEnd" date NULL;
                ALTER TABLE appraisal_cycles ADD COLUMN IF NOT EXISTS "IncrementBudgetPercent" numeric(5,2) NOT NULL DEFAULT 8;
                CREATE TABLE IF NOT EXISTS lookup_options (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "Kind" character varying(20) NOT NULL,
                    "Name" character varying(80) NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "IX_lookup_options_Kind_Name" ON lookup_options ("Kind", "Name");
                CREATE TABLE IF NOT EXISTS employee_skills (
                    "Id" uuid NOT NULL PRIMARY KEY,
                    "EmployeeId" uuid NOT NULL,
                    "SkillName" character varying(60) NOT NULL,
                    "Years" numeric(4,1) NOT NULL,
                    "Rating" integer NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "IX_employee_skills_EmployeeId_SkillName" ON employee_skills ("EmployeeId", "SkillName");
                """);
        }
    }
    foreach ((string kind, string[] names) in LookupDefaults.All)
    {
        if (!await db.LookupOptions.AnyAsync(o => o.Kind == kind))
        {
            db.LookupOptions.AddRange(names.Select(n => new LookupOption { Id = Guid.NewGuid(), Kind = kind, Name = n }));
            await db.SaveChangesAsync();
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

// A pending user has no employee record yet, so identity state rather than a permission decides this.
static bool HasRoleHeader(HttpContext ctx, string role)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserRoles, out StringValues val))
    {
        return false;
    }

    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Any(r => string.Equals(r, role, StringComparison.OrdinalIgnoreCase));
}

static bool HasPermission(HttpContext ctx, string key)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserPermissions, out StringValues val))
    {
        return false;
    }

    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Contains(key, StringComparer.OrdinalIgnoreCase);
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
        e.Role, e.IsActive, e.Responsibility, e.JoinedAtUtc, e.KeyResponsibilities);
}

app.MapPermissionEndpoints();

// ======================== PICK-LISTS AND SKILLS ========================

static string? LookupKind(string kind) => kind.ToLowerInvariant() switch
{
    "designations" => "Designation",
    "responsibilities" => "Responsibility",
    _ => null
};

static async Task<List<string>> LookupNamesAsync(OrgDbContext db, string kind, CancellationToken ct)
{
    List<string> names = await db.LookupOptions.Where(o => o.Kind == kind).Select(o => o.Name).ToListAsync(ct);
    if (kind == "Designation")
    {
        // People brought in by the directory sync may hold a designation that is not on the list yet.
        names.AddRange(await db.Employees.Select(e => e.Designation).Distinct().ToListAsync(ct));
    }
    else
    {
        names.AddRange(await db.Employees.Where(e => e.Responsibility != "").Select(e => e.Responsibility).Distinct().ToListAsync(ct));
    }

    return [.. names.Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase)];
}

app.MapGet("/api/org/lookups/{kind}", async (string kind, OrgDbContext db, CancellationToken ct) =>
{
    string? key = LookupKind(kind);
    return key is null ? Results.NotFound() : Results.Ok(await LookupNamesAsync(db, key, ct));
});

app.MapPost("/api/org/lookups/{kind}", async (string kind, LookupNameRequest request, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    string? key = LookupKind(kind);
    if (key is null)
    {
        return Results.NotFound();
    }

    if (!HasPermission(ctx, "users.manage") && !HasPermission(ctx, "goals.review"))
    {
        return Results.Json(new { error = "Only Admins and managers can add to this list." }, statusCode: StatusCodes.Status403Forbidden);
    }

    string name = request.Name?.Trim() ?? string.Empty;
    if (name.Length is 0 or > 80)
    {
        return Results.BadRequest(new { error = "Enter a name of up to 80 characters." });
    }

    if ((await LookupNamesAsync(db, key, ct)).Contains(name, StringComparer.OrdinalIgnoreCase))
    {
        return Results.Conflict(new { error = $"'{name}' is already on the list." });
    }

    db.LookupOptions.Add(new LookupOption { Id = Guid.NewGuid(), Kind = key, Name = name });
    await db.SaveChangesAsync(ct);
    return Results.Ok(await LookupNamesAsync(db, key, ct));
});

static SkillDto ToSkillDto(EmployeeSkill s) => new(s.Id, s.SkillName, s.Years, s.Rating);

app.MapGet("/api/org/me/skills", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    List<EmployeeSkill> skills = await db.EmployeeSkills.Where(s => s.EmployeeId == actorId.Value).OrderBy(s => s.SkillName).ToListAsync(ct);
    return Results.Ok(skills.Select(ToSkillDto));
});

app.MapPut("/api/org/me/skills", async (
    SaveSkillsRequest request,
    IValidator<SaveSkillsRequest> validator,
    HttpContext ctx,
    OrgDbContext db,
    CancellationToken ct) =>
{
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

    db.EmployeeSkills.RemoveRange(await db.EmployeeSkills.Where(s => s.EmployeeId == actorId.Value).ToListAsync(ct));
    // Saved in two steps so the unique index never sees an old and a new row with the same name.
    await db.SaveChangesAsync(ct);
    db.EmployeeSkills.AddRange(request.Skills.Select(s => new EmployeeSkill
    {
        Id = Guid.NewGuid(),
        EmployeeId = actorId.Value,
        SkillName = s.SkillName.Trim(),
        Years = Math.Round(s.Years, 1),
        Rating = s.Rating
    }));
    await db.SaveChangesAsync(ct);

    List<EmployeeSkill> saved = await db.EmployeeSkills.Where(s => s.EmployeeId == actorId.Value).OrderBy(s => s.SkillName).ToListAsync(ct);
    return Results.Ok(saved.Select(ToSkillDto));
});

// The skills of everyone the caller may see, for the team filter.
app.MapGet("/api/org/team-skills", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    bool all = HasPermission(ctx, "people.read.all");
    if (!all && !HasPermission(ctx, "goals.review"))
    {
        return Results.Json(new { error = "Only managers and Admins can filter a team by skill." }, statusCode: StatusCodes.Status403Forbidden);
    }

    List<TeamSkillDto> skills = await (
        from s in db.EmployeeSkills
        join e in db.Employees on s.EmployeeId equals e.Id
        where e.IsActive && (all || e.L1ManagerId == actorId.Value || e.L2ManagerId == actorId.Value)
        select new TeamSkillDto(s.EmployeeId, s.SkillName, s.Years, s.Rating)).ToListAsync(ct);
    return Results.Ok(skills);
});

app.MapGet("/api/org/skills/{employeeId:guid}", async (Guid employeeId, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    Employee? target = await db.Employees.FirstOrDefaultAsync(e => e.Id == employeeId, ct);
    if (target is null)
    {
        return Results.NotFound();
    }

    bool allowed = employeeId == actorId.Value
        || HasPermission(ctx, "people.read.all")
        || (HasPermission(ctx, "goals.review") && (target.L1ManagerId == actorId.Value || target.L2ManagerId == actorId.Value));
    if (!allowed)
    {
        return Results.Json(new { error = "You can only view skills of people who report to you." }, statusCode: StatusCodes.Status403Forbidden);
    }

    List<EmployeeSkill> skills = await db.EmployeeSkills.Where(s => s.EmployeeId == employeeId).OrderBy(s => s.SkillName).ToListAsync(ct);
    return Results.Ok(skills.Select(ToSkillDto));
});

app.MapGet("/api/org/people/{employeeId:guid}", async (Guid employeeId, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    Employee? target = await db.Employees.FirstOrDefaultAsync(e => e.Id == employeeId, ct);
    if (target is null)
    {
        return Results.NotFound();
    }

    bool allowed = employeeId == actorId.Value
        || HasPermission(ctx, "people.read.all")
        || (HasPermission(ctx, "goals.review") && (target.L1ManagerId == actorId.Value || target.L2ManagerId == actorId.Value));
    if (!allowed)
    {
        return Results.Json(new { error = "You can only view people who report to you." }, statusCode: StatusCodes.Status403Forbidden);
    }

    Dictionary<Guid, Employee> all = await db.Employees.Include(e => e.Department).ToDictionaryAsync(e => e.Id, ct);
    return Results.Ok(ToDto(all[employeeId], all));
});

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
        bool isAdmin = HasPermission(ctx, "people.read.all");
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
            c.Snapshots.Count, c.CreatedAtUtc, c.ActivatedAtUtc, c.CycleType, c.ReviewPeriodStart, c.ReviewPeriodEnd, c.IncrementBudgetPercent))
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
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
        CycleType = request.CycleType,
        ReviewPeriodStart = request.ReviewPeriodStart,
        ReviewPeriodEnd = request.ReviewPeriodEnd,
        IncrementBudgetPercent = request.IncrementBudgetPercent,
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
        0, cycle.CreatedAtUtc, cycle.ActivatedAtUtc, cycle.CycleType, cycle.ReviewPeriodStart, cycle.ReviewPeriodEnd, cycle.IncrementBudgetPercent));
});

app.MapPut("/api/org/cycles/{id:guid}", async (
    Guid id,
    HttpContext ctx,
    CreateCycleRequest request,
    IValidator<CreateCycleRequest> validator,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    cycle.CycleType = request.CycleType;
    cycle.ReviewPeriodStart = request.ReviewPeriodStart;
    cycle.ReviewPeriodEnd = request.ReviewPeriodEnd;
    cycle.IncrementBudgetPercent = request.IncrementBudgetPercent;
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
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    if (!HasPermission(ctx, "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
        snapshotCount, cycle.CreatedAtUtc, cycle.ActivatedAtUtc, cycle.CycleType, cycle.ReviewPeriodStart, cycle.ReviewPeriodEnd, cycle.IncrementBudgetPercent));
});

// ======================== ADMIN PORTAL USER & HIERARCHY ENDPOINTS ========================

app.MapGet("/api/org/admin/users", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
        Responsibility = request.Responsibility?.Trim() ?? string.Empty,
        KeyResponsibilities = request.KeyResponsibilities?.Trim() ?? string.Empty,
        JoinedAtUtc = request.JoinedOn.HasValue ? request.JoinedOn.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) : DateTime.UtcNow,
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

app.MapPost("/api/org/departments", async (
    HttpContext ctx, AddDepartmentRequest request, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage") && !HasPermission(ctx, "goals.review"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    string name = request.Name?.Trim() ?? string.Empty;
    if (name.Length is 0 or > 120)
    {
        return Results.BadRequest(new { error = "Enter a project or team name (up to 120 letters)." });
    }

    if (await db.Departments.AnyAsync(d => d.Name.ToLower() == name.ToLower(), ct))
    {
        return Results.Conflict(new { error = "This project or team already exists." });
    }

    var dept = new Department { Id = Guid.NewGuid(), Name = name, Code = await DepartmentCodes.NextAsync(db, name, ct) };
    db.Departments.Add(dept);
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/org/departments/{dept.Id}", new DepartmentDto(dept.Id, dept.Name, dept.Code));
});

app.MapDelete("/api/org/departments/{id:guid}", async (Guid id, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    Department? dept = await db.Departments.FirstOrDefaultAsync(d => d.Id == id, ct);
    if (dept is null)
    {
        return Results.NotFound();
    }

    if (await db.Employees.AnyAsync(e => e.DepartmentId == id, ct))
    {
        return Results.Conflict(new { error = "People are still in this project or team. Move them first." });
    }

    db.Departments.Remove(dept);
    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

app.MapPost("/api/org/admin/users/import", async (
    HttpContext ctx, ImportUsersRequest request, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    if (request.Rows is null || request.Rows.Count == 0 || request.Rows.Count > 500)
    {
        return Results.BadRequest(new { error = "Upload between 1 and 500 people at a time." });
    }

    var errors = new List<ImportRowError>();
    Dictionary<string, Employee> byCode = await db.Employees.ToDictionaryAsync(e => e.EmployeeCode.ToUpper(), ct);
    HashSet<string> emails = [.. (await db.Employees.Select(e => e.Email.ToLower()).ToListAsync(ct))];
    Dictionary<string, Department> depts = await db.Departments.ToDictionaryAsync(d => d.Name.ToLower(), ct);
    List<AppraisalCycle> activeCycles = await db.AppraisalCycles.Where(c => c.Status == CycleStatus.Active).ToListAsync(ct);
    int created = 0;
    int rowNo = 1;
    foreach (ImportUserRow row in request.Rows)
    {
        rowNo++;
        string code = row.EmployeeCode?.Trim().ToUpperInvariant() ?? string.Empty;
        string email = row.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        string role = string.IsNullOrWhiteSpace(row.UserType) ? AppRoles.Employee : row.UserType.Trim();
        role = new[] { AppRoles.Admin, AppRoles.Manager, AppRoles.Employee }
            .FirstOrDefault(r => string.Equals(r, role, StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
        string? problem = null;
        if (code.Length is 0 or > 32 || string.IsNullOrWhiteSpace(row.FullName) || row.FullName.Trim().Length > 150)
        {
            problem = "Employee ID and full name are required.";
        }
        else if (!email.Contains('@') || email.Length > 200)
        {
            problem = "Work email is not valid.";
        }
        else if (string.IsNullOrWhiteSpace(row.JobTitle) || row.JobTitle.Trim().Length > 120)
        {
            problem = "Job title is required.";
        }
        else if (string.IsNullOrWhiteSpace(row.Project) || row.Project.Trim().Length > 120)
        {
            problem = "Project or team is required.";
        }
        else if (role.Length == 0)
        {
            problem = "User type must be Admin, Manager or Employee.";
        }
        else if (byCode.ContainsKey(code))
        {
            problem = "This employee ID already exists.";
        }
        else if (emails.Contains(email))
        {
            problem = "This email already exists.";
        }

        Employee? manager = null;
        if (problem is null && !string.IsNullOrWhiteSpace(row.ManagerCode))
        {
            if (!byCode.TryGetValue(row.ManagerCode.Trim().ToUpperInvariant(), out manager))
            {
                problem = $"Manager ID {row.ManagerCode.Trim()} was not found. List managers above their team.";
            }
            else if (string.Equals(manager.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
            {
                problem = "An Employee cannot be a manager.";
            }
        }
        else if (problem is null && role == AppRoles.Employee)
        {
            problem = "Every Employee needs a manager ID.";
        }

        if (problem is not null)
        {
            errors.Add(new ImportRowError(rowNo, problem));
            continue;
        }

        string projectName = row.Project.Trim();
        if (!depts.TryGetValue(projectName.ToLower(), out Department? dept))
        {
            dept = new Department { Id = Guid.NewGuid(), Name = projectName, Code = await DepartmentCodes.NextAsync(db, projectName, ct) };
            db.Departments.Add(dept);
            await db.SaveChangesAsync(ct);
            depts[projectName.ToLower()] = dept;
        }

        var emp = new Employee
        {
            Id = Guid.NewGuid(),
            EmployeeCode = code,
            FullName = row.FullName.Trim(),
            Email = email,
            Designation = row.JobTitle.Trim(),
            DepartmentId = dept.Id,
            L1ManagerId = manager?.Id,
            L2ManagerId = manager?.L1ManagerId,
            Role = role,
            Responsibility = (row.Responsibility?.Trim() ?? string.Empty) is { Length: <= 80 } r ? r : string.Empty,
            KeyResponsibilities = (row.KeyResponsibilities?.Trim() ?? string.Empty) is { Length: <= 2000 } k ? k : string.Empty,
            JoinedAtUtc = row.JoinedOn.HasValue ? row.JoinedOn.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) : DateTime.UtcNow,
            IsActive = true
        };
        db.Employees.Add(emp);
        byCode[code] = emp;
        emails.Add(email);
        foreach (AppraisalCycle cycle in activeCycles)
        {
            db.CycleEmployeeSnapshots.Add(new CycleEmployeeSnapshot
            {
                Id = Guid.NewGuid(),
                CycleId = cycle.Id,
                EmployeeId = emp.Id,
                DepartmentId = dept.Id,
                DepartmentName = dept.Name,
                L1ManagerId = emp.L1ManagerId,
                L2ManagerId = emp.L2ManagerId,
                Designation = emp.Designation,
                SnapshotAtUtc = DateTime.UtcNow
            });
        }

        created++;
    }

    await db.SaveChangesAsync(ct);
    return Results.Ok(new ImportUsersResult(created, errors));
});

app.MapPut("/api/org/admin/users/{id:guid}", async (
    Guid id,
    HttpContext ctx,
    UpdateUserRequest request,
    IValidator<UpdateUserRequest> validator,
    OrgDbContext db,
    CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    emp.Responsibility = request.Responsibility?.Trim() ?? emp.Responsibility;
    emp.KeyResponsibilities = request.KeyResponsibilities?.Trim() ?? emp.KeyResponsibilities;
    if (request.JoinedOn.HasValue)
    {
        emp.JoinedAtUtc = request.JoinedOn.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
    }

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

    bool isAdmin = HasPermission(ctx, "people.read.all");
    bool isManager = HasPermission(ctx, "goals.review");
    if (!isAdmin && !isManager)
    {
        return Results.Json(new { error = "You do not have permission to view the team." }, statusCode: StatusCodes.Status403Forbidden);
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

// ======================== ADMIN DELETE AND RESTORE (people and draft cycles) ========================

app.MapGet("/api/org/admin/trash", async (HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    List<Employee> people = await db.Employees.Where(e => e.DeletedAtUtc != null && !e.IsActive).ToListAsync(ct);
    List<AppraisalCycle> cycles = await db.AppraisalCycles.IgnoreQueryFilters().Where(c => c.DeletedAtUtc != null).ToListAsync(ct);
    Dictionary<Guid, string> names = await db.Employees.ToDictionaryAsync(e => e.Id, e => e.FullName, ct);
    string By(Guid? id) => id is not null && names.TryGetValue(id.Value, out string? name) ? name : "Admin";
    return Results.Ok(people
        .Select(e => new DeletedOrgRecordDto(e.Id, "person", $"Person · {e.FullName}", By(e.DeletedBy), e.DeleteReason ?? "", e.DeletedAtUtc!.Value))
        .Concat(cycles.Select(c => new DeletedOrgRecordDto(c.Id, "cycle", $"Cycle · {c.Name}", By(c.DeletedBy), c.DeleteReason ?? "", c.DeletedAtUtc!.Value)))
        .OrderByDescending(x => x.DeletedAtUtc));
});

app.MapPost("/api/org/admin/trash", async (
    DeleteOrgRecordRequest request, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    string why = request.Reason?.Trim() ?? string.Empty;
    if (why.Length is < 5 or > 500)
    {
        return Results.BadRequest(new { error = "Give a reason of 5 to 500 characters." });
    }

    if (request.Kind == "person")
    {
        if (request.ItemId == actorId.Value)
        {
            return Results.Json(new { error = "You cannot delete your own record." }, statusCode: StatusCodes.Status403Forbidden);
        }

        Employee? person = await db.Employees.FirstOrDefaultAsync(e => e.Id == request.ItemId && e.IsActive, ct);
        if (person is null)
        {
            return Results.NotFound();
        }

        if (await db.Employees.AnyAsync(e => e.IsActive && (e.L1ManagerId == person.Id || e.L2ManagerId == person.Id), ct))
        {
            return Results.Conflict(new { error = "Give the people who report to them a new manager first." });
        }

        person.IsActive = false;
        person.DeletedAtUtc = DateTime.UtcNow;
        person.DeletedBy = actorId;
        person.DeleteReason = why;
    }
    else
    {
        return Results.BadRequest(new { error = "Unknown kind of record." });
    }

    await db.SaveChangesAsync(ct);
    return Results.NoContent();
});

app.MapPost("/api/org/admin/trash/{kind}/{id:guid}/restore", async (
    string kind, Guid id, HttpContext ctx, OrgDbContext db, CancellationToken ct) =>
{
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    if (kind == "person")
    {
        Employee? person = await db.Employees.FirstOrDefaultAsync(e => e.Id == id && e.DeletedAtUtc != null, ct);
        if (person is null)
        {
            return Results.NotFound();
        }

        person.IsActive = true;
        person.DeletedAtUtc = null;
        person.DeletedBy = null;
        person.DeleteReason = null;
    }
    else
    {
        AppraisalCycle? cycle = await db.AppraisalCycles.IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.Id == id && c.DeletedAtUtc != null, ct);
        if (cycle is null)
        {
            return Results.NotFound();
        }

        if (await db.AppraisalCycles.AnyAsync(c => c.Name.ToLower() == cycle.Name.ToLower(), ct))
        {
            return Results.Conflict(new { error = "A cycle with this name already exists. Rename it first." });
        }

        cycle.DeletedAtUtc = null;
        cycle.DeletedBy = null;
        cycle.DeleteReason = null;
    }

    await db.SaveChangesAsync(ct);
    return Results.NoContent();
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
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
    if (!HasPermission(ctx, "users.manage"))
    {
        return Results.Json(new { error = "You do not have permission to do this." }, statusCode: StatusCodes.Status403Forbidden);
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
        c.Snapshots.Count, c.CreatedAtUtc, c.ActivatedAtUtc, c.CycleType, c.ReviewPeriodStart, c.ReviewPeriodEnd, c.IncrementBudgetPercent));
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
                s.L2ManagerId, l2?.FullName, e.Role, e.IsActive, e.Responsibility, e.JoinedAtUtc, e.KeyResponsibilities);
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


internal static class LookupDefaults
{
    public static readonly (string Kind, string[] Names)[] All =
    [
        ("Designation",
        [
            "Software Engineer", "Senior Software Engineer", "Lead Engineer", "Principal Engineer", "Engineering Manager",
            "QA Engineer", "Senior QA Engineer", "Product Manager", "Business Analyst", "DevOps Engineer"
        ]),
        ("Responsibility",
        [
            "People Manager", "Scrum Master", "Developer", "Tester", "Product Owner", "Tech Lead", "Business Analyst", "Designer"
        ])
    ];
}

internal static class DepartmentCodes
{
    public static async Task<string> NextAsync(OrgDbContext db, string name, CancellationToken ct)
    {
        string letters = new([.. name.Where(char.IsLetterOrDigit).Take(4)]);
        string baseCode = (letters.Length == 0 ? "DEP" : letters).ToUpperInvariant();
        string code = baseCode;
        int n = 1;
        while (await db.Departments.AnyAsync(d => d.Code == code, ct))
        {
            code = $"{baseCode}{++n}";
        }

        return code;
    }
}
