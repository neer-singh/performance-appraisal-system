using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Middleware;
using AppraisalService.Services;
using AppraisalService.Validators;

using Contracts.Security;

using FluentValidation;

using MassTransit;

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Primitives;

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

builder.Services.AddDbContext<AppraisalDbContext>((sp, options) =>
{
    IConfiguration cfg = sp.GetRequiredService<IConfiguration>();
    if (cfg.GetValue<bool>("UseInMemoryDb"))
    {
        options.UseInMemoryDatabase(cfg["InMemoryDbName"] ?? "appraisal_test_db");
    }
    else
    {
        options.UseNpgsql(cfg.GetConnectionString("AppraisalDb"));
    }
});

builder.Services.AddValidatorsFromAssemblyContaining<SaveGoalPlanValidator>();

string orgUrl = builder.Configuration["Services:OrgServiceUrl"] ?? "http://localhost:5001";
builder.Services.AddHttpClient<IOrgClient, OrgClient>(client =>
{
    client.BaseAddress = new Uri(orgUrl);
    client.Timeout = TimeSpan.FromSeconds(5);
});

bool useInMemoryBus = builder.Configuration.GetValue<bool>("UseInMemoryBus");
bool useInMemoryDb = builder.Configuration.GetValue<bool>("UseInMemoryDb");
builder.Services.AddMassTransit(x =>
{
    if (!useInMemoryDb)
    {
        // Transactional outbox: Publish() writes to appraisal_db inside the caller's SaveChanges transaction,
        // and a background delivery service forwards committed messages to RabbitMQ (at-least-once).
        x.AddEntityFrameworkOutbox<AppraisalDbContext>(o =>
        {
            o.UsePostgres();
            o.UseBusOutbox();
            o.QueryDelay = TimeSpan.FromSeconds(1);
            o.DuplicateDetectionWindow = TimeSpan.FromMinutes(30);
        });
    }

    if (useInMemoryBus)
    {
        x.UsingInMemory((context, cfg) => cfg.ConfigureEndpoints(context));
    }
    else
    {
        x.UsingRabbitMq((context, cfg) =>
        {
            string host = builder.Configuration["RabbitMq:Host"] ?? "localhost";
            string user = builder.Configuration["RabbitMq:Username"] ?? "guest";
            string pass = builder.Configuration["RabbitMq:Password"] ?? "guest";
            cfg.Host(host, "/", h =>
            {
                h.Username(user);
                h.Password(pass);
            });
            cfg.ConfigureEndpoints(context);
        });
    }
});

builder.Services.AddScoped<GoalAppService>();
builder.Services.AddScoped<AppraisalReviewService>();
builder.Services.AddScoped<Phase3Service>();
builder.Services.AddScoped<FeedbackService>();
builder.Services.AddScoped<PipService>();
builder.Services.AddHostedService<PipAutoAcknowledgeWorker>();
builder.Services.AddScoped<IdpService>();
builder.Services.AddScoped<ReviewFlowService>();
builder.Services.AddScoped<TrashService>();
builder.Services.AddScoped<ProgressService>();

WebApplication app = builder.Build();

// A concurrent edit of the same goal plan or review loses cleanly with 409 instead of a 500.
app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (DbUpdateConcurrencyException)
    {
        if (context.Response.HasStarted)
        {
            throw;
        }

        context.Response.StatusCode = StatusCodes.Status409Conflict;
        await context.Response.WriteAsJsonAsync(new { error = "This record was changed by someone else. Reload and try again." });
    }
});

using (IServiceScope scope = app.Services.CreateScope())
{
    AppraisalDbContext db = scope.ServiceProvider.GetRequiredService<AppraisalDbContext>();
    if (!app.Configuration.GetValue<bool>("UseInMemoryDb"))
    {
        await db.Database.EnsureCreatedAsync();
        await AppraisalSchemaInitializer.EnsurePhase2Async(db);
        await AppraisalSchemaInitializer.EnsurePhase3Async(db);
        await AppraisalSchemaInitializer.EnsurePhase4Async(db);
        await AppraisalSchemaInitializer.EnsureOutboxAsync(db);
    }
    if (app.Configuration.GetValue<bool>("DemoSeed:Enabled"))
    {
        await AppraisalSeedData.SeedAsync(db);
    }
}

app.UseMiddleware<InternalGatewayMiddleware>();

// A closed cycle is read-only for everyone, Admin included. PIPs are follow-ups, so they carry on.
app.Use(async (context, next) =>
{
    if (!HttpMethods.IsGet(context.Request.Method)
        && !HttpMethods.IsHead(context.Request.Method)
        && Guid.TryParse(context.Request.RouteValues["cycleId"]?.ToString(), out Guid cycleId)
        && !context.Request.Path.Value!.Contains("/pip/", StringComparison.OrdinalIgnoreCase))
    {
        IOrgClient org = context.RequestServices.GetRequiredService<IOrgClient>();
        OrgCycleDto? cycle = await org.GetCycleAsync(cycleId, context.RequestAborted);
        if (string.Equals(cycle?.Status, "Closed", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status409Conflict;
            await context.Response.WriteAsJsonAsync(new { error = "This cycle is closed. An Admin must reopen it to make changes." });
            return;
        }
    }

    await next();
});

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "AppraisalService" }));

static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out StringValues val) && Guid.TryParse(val.ToString(), out Guid id)
        ? id
        : null;

static string GetActorName(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserName, out StringValues val) ? val.ToString() : "";

static IReadOnlyCollection<string> GetActorPermissions(HttpContext ctx)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserPermissions, out StringValues val))
    {
        return [];
    }

    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

static string GetCorrelationId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.CorrelationId, out StringValues val) && !string.IsNullOrWhiteSpace(val.ToString())
        ? val.ToString()
        : ctx.TraceIdentifier;

static IResult ToHttpResult<T>(ServiceResult<T> result)
{
    if (result.Success)
    {
        return Results.Ok(result.Data);
    }

    return result.StatusCode switch
    {
        StatusCodes.Status400BadRequest => Results.BadRequest(new { error = result.Error, errors = result.Errors }),
        StatusCodes.Status403Forbidden => Results.Json(new { error = result.Error }, statusCode: StatusCodes.Status403Forbidden),
        StatusCodes.Status404NotFound => Results.NotFound(new { error = result.Error }),
        StatusCodes.Status409Conflict => Results.Conflict(new { error = result.Error }),
        _ => Results.Problem(result.Error, statusCode: result.StatusCode)
    };
}

// What would be left unfinished if the cycle were closed now.
app.MapGet("/api/appraisals/cycles/{cycleId:guid}/pending", async (
    Guid cycleId, HttpContext ctx, AppraisalDbContext db, CancellationToken ct) =>
{
    if (!Perm.Has(GetActorPermissions(ctx), "cycles.manage"))
    {
        return Results.Json(new { error = "You do not have permission to view this." }, statusCode: StatusCodes.Status403Forbidden);
    }

    return Results.Ok(new
    {
        goalPlans = await db.GoalPlans.CountAsync(x => x.CycleId == cycleId
            && x.Status != GoalPlanStatus.Approved && x.Status != GoalPlanStatus.Locked, ct),
        reviews = await db.AppraisalReviews.CountAsync(x => x.CycleId == cycleId && x.Status != AppraisalReviewStatus.Calibrated, ct),
        feedback = await db.FeedbackRequests.CountAsync(x => x.CycleId == cycleId && x.SubmittedAtUtc == null, ct),
        compensation = await db.CompensationRecommendations.CountAsync(x => x.CycleId == cycleId
            && (x.Status == CompensationStatus.PendingManager || x.Status == CompensationStatus.PendingAdmin), ct)
    });
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/me", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<GoalPlanDto> res = await service.GetGoalPlanAsync(cycleId, actorId.Value, actorId.Value, GetActorPermissions(ctx), ct);
    return ToHttpResult(res);
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/goals/me", async (
    Guid cycleId,
    SaveGoalPlanRequest request,
    IValidator<SaveGoalPlanRequest> validator,
    HttpContext ctx,
    GoalAppService service,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    FluentValidation.Results.ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    IReadOnlyCollection<string> roles = GetActorPermissions(ctx);
    string primaryRole = Perm.Label(roles);
    ServiceResult<GoalPlanDto> res = await service.SaveDraftAsync(cycleId, actorId.Value, primaryRole, GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/goals/{kraId:guid}/status", async (
    Guid cycleId,
    Guid kraId,
    UpdateGoalStatusRequest request,
    HttpContext ctx,
    GoalAppService service,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    ServiceResult<GoalPlanDto> res = await service.UpdateGoalStatusAsync(
        cycleId, kraId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/goals/{kraId:guid}/rating", async (
    Guid cycleId,
    Guid kraId,
    RateGoalRequest request,
    HttpContext ctx,
    GoalAppService service,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    ServiceResult<GoalPlanDto> res = await service.RateGoalAsync(
        cycleId, kraId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/me/add", async (
    Guid cycleId, AddGoalRequest request, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AddGoalAsync(cycleId, actorId.Value, Perm.Label(GetActorPermissions(ctx)), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/{kraId:guid}/edit-request", async (
    Guid cycleId, Guid kraId, GoalEditRequest request, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.RequestGoalEditAsync(cycleId, kraId, actorId.Value, Perm.Label(GetActorPermissions(ctx)), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/{kraId:guid}/edit-request/decision", async (
    Guid cycleId, Guid kraId, GoalEditDecisionRequest request, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    return ToHttpResult(await service.DecideGoalEditAsync(cycleId, kraId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/goals/{kraId:guid}", async (
    Guid cycleId, Guid kraId, EditGoalRequest request, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    return ToHttpResult(await service.EditGoalAsync(cycleId, kraId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/me/submit", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> roles = GetActorPermissions(ctx);
    string primaryRole = Perm.Label(roles);
    ServiceResult<GoalPlanDto> res = await service.SubmitAsync(cycleId, actorId.Value, primaryRole, GetCorrelationId(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/team", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<List<TeamGoalRowDto>> res = await service.GetTeamGoalsAsync(cycleId, actorId.Value, GetActorPermissions(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<GoalPlanDto> res = await service.GetGoalPlanAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/timeline", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<List<AuditEventDto>> res = await service.GetTimelineAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/review", async (
    Guid cycleId,
    Guid empId,
    ReviewGoalPlanRequest request,
    IValidator<ReviewGoalPlanRequest> validator,
    HttpContext ctx,
    GoalAppService service,
    CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    FluentValidation.Results.ValidationResult validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
    {
        return Results.ValidationProblem(validation.ToDictionary());
    }

    ServiceResult<GoalPlanDto> res = await service.ReviewAsync(
        cycleId, empId, actorId.Value, GetActorName(ctx), GetActorPermissions(ctx), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/lock", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<GoalPlanDto> res = await service.LockAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), GetCorrelationId(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/trash/items", async (
    Guid cycleId, string kind, HttpContext ctx, TrashService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    return actorId is null
        ? Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized)
        : ToHttpResult(await service.ItemsAsync(cycleId, kind, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/trash", async (
    Guid cycleId, HttpContext ctx, TrashService service, CancellationToken ct) =>
    ToHttpResult(await service.ListAsync(cycleId, GetActorPermissions(ctx), ct)));

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/trash", async (
    Guid cycleId, DeleteRecordRequest request, HttpContext ctx, TrashService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    return actorId is null
        ? Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized)
        : ToHttpResult(await service.DeleteAsync(cycleId, actorId.Value, GetActorName(ctx), GetActorPermissions(ctx), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/trash/{recordId:guid}/restore", async (
    Guid recordId, HttpContext ctx, TrashService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    return actorId is null
        ? Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized)
        : ToHttpResult(await service.RestoreAsync(recordId, actorId.Value, GetActorPermissions(ctx), GetCorrelationId(ctx), ct));
});

app.MapGet("/api/appraisals/competency-frameworks", async (
    Guid? departmentId, string? role, bool? includeInactive, AppraisalReviewService service, CancellationToken ct) =>
    ToHttpResult(await service.GetFrameworksAsync(departmentId, role, ct, includeInactive == true)));

app.MapPost("/api/appraisals/competency-frameworks", async (
    SaveCompetencyFrameworkRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SaveFrameworkAsync(actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPut("/api/appraisals/competency-frameworks/{id:guid}", async (
    Guid id, SaveCompetencyFrameworkRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.ChangeFrameworkAsync(id, actorId.Value, GetActorPermissions(ctx), request, null, ct));
});

app.MapDelete("/api/appraisals/competency-frameworks/{id:guid}", async (
    Guid id, string? reason, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.ChangeFrameworkAsync(id, actorId.Value, GetActorPermissions(ctx), null, reason, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/me", async (
    Guid cycleId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetReviewAsync(cycleId, actorId.Value, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetReviewAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/reviews/me/self", async (
    Guid cycleId, SaveSelfAppraisalRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    string role = Perm.Label(GetActorPermissions(ctx));
    return ToHttpResult(await service.SaveSelfDraftAsync(cycleId, actorId.Value, actorId.Value, role, GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/me/self/submit", async (
    Guid cycleId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    string role = Perm.Label(GetActorPermissions(ctx));
    return ToHttpResult(await service.SubmitSelfAsync(cycleId, actorId.Value, actorId.Value, role, GetCorrelationId(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/l1", async (
    Guid cycleId, Guid empId, SubmitManagerReviewRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SubmitManagerReviewAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx),
        GetCorrelationId(ctx), ReviewLevel.L1, request, ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/l2", async (
    Guid cycleId, Guid empId, SubmitManagerReviewRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SubmitManagerReviewAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx),
        GetCorrelationId(ctx), ReviewLevel.L2, request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/l2-private-notes", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetPrivateNotesAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/progress", async (
    Guid cycleId, HttpContext ctx, ProgressService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetAsync(cycleId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/idp/me", async (
    Guid cycleId, HttpContext ctx, IdpService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetAsync(cycleId, actorId.Value, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/idp/me", async (
    Guid cycleId, SaveIdpRequest request, HttpContext ctx, IdpService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SaveAsync(cycleId, actorId.Value, Perm.Label(GetActorPermissions(ctx)), GetCorrelationId(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/idp/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, IdpService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/idp/employee/{empId:guid}/sign", async (
    Guid cycleId, Guid empId, SignIdpRequest request, HttpContext ctx, IdpService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    return ToHttpResult(await service.SignAsync(cycleId, empId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/idp/employee/{empId:guid}/send-back", async (
    Guid cycleId, Guid empId, ReturnIdpRequest request, HttpContext ctx, IdpService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    return ToHttpResult(await service.SendBackAsync(cycleId, empId, actorId.Value, GetActorName(ctx), permissions, Perm.Label(permissions), GetCorrelationId(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/team", async (
    Guid cycleId, HttpContext ctx, ReviewFlowService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetTeamAsync(cycleId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/skip-self", async (
    Guid cycleId, Guid empId, ReviewReasonRequest request, HttpContext ctx, ReviewFlowService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SkipSelfAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/send-back", async (
    Guid cycleId, Guid empId, ReviewReasonRequest request, HttpContext ctx, ReviewFlowService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SendBackAsync(cycleId, empId, actorId.Value, GetActorName(ctx), GetActorPermissions(ctx), GetCorrelationId(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/sign", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> permissions = GetActorPermissions(ctx);
    return ToHttpResult(await service.SignReviewAsync(cycleId, empId, actorId.Value, permissions, Perm.Label(permissions), GetCorrelationId(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/calibrate", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CalibrateAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), GetCorrelationId(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/employee/{empId:guid}/requests", async (
    Guid cycleId, Guid empId, CreateFeedbackRequest request, HttpContext ctx, FeedbackService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.RequestAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/employee/{empId:guid}/requests", async (
    Guid cycleId, Guid empId, HttpContext ctx, FeedbackService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.ResultsAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/sent", async (
    Guid cycleId, HttpContext ctx, FeedbackService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SentAsync(cycleId, actorId.Value, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/me/requests", async (
    Guid cycleId, HttpContext ctx, FeedbackService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.MyTasksAsync(cycleId, actorId.Value, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/requests/{requestId:guid}/response", async (
    Guid cycleId, Guid requestId, SubmitFeedbackRequest request, HttpContext ctx, FeedbackService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SubmitAsync(cycleId, requestId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions", async (
    Guid cycleId, CreateCalibrationSessionRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CreateCalibrationSessionAsync(cycleId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationSessionsAsync(cycleId, GetActorPermissions(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions/{sessionId:guid}/employees/{empId:guid}", async (
    Guid cycleId, Guid sessionId, Guid empId, CalibrationAdjustmentRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AdjustCalibrationAsync(cycleId, sessionId, empId, actorId.Value,
        GetActorPermissions(ctx), GetCorrelationId(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions/{sessionId:guid}", async (
    Guid cycleId, Guid sessionId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationAsync(cycleId, sessionId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions/{sessionId:guid}/employees/{empId:guid}/audit", async (
    Guid cycleId, Guid sessionId, Guid empId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationAuditAsync(cycleId, sessionId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/compensation/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, CompensationRecommendationRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.RecommendCompensationAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/compensation/{recommendationId:guid}/manager-approval", async (
    Guid cycleId, Guid recommendationId, CompensationDecisionRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.DecideCompensationAsync(cycleId, recommendationId, actorId.Value,
        GetActorPermissions(ctx), "manager", request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/compensation/{recommendationId:guid}/admin-approval", async (
    Guid cycleId, Guid recommendationId, CompensationDecisionRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.DecideCompensationAsync(cycleId, recommendationId, actorId.Value,
        GetActorPermissions(ctx), "admin", request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/compensation", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCycleCompensationAsync(cycleId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/compensation/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCompensationAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/pip/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetEmployeePlansAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, CreatePipRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CreateAsync(cycleId, empId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/acknowledge", async (
    Guid cycleId, Guid planId, PipAcknowledgementRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AcknowledgeAsync(cycleId, planId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/hr-cosign", async (
    Guid cycleId, Guid planId, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CosignAsync(cycleId, planId, actorId.Value, GetActorPermissions(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/milestones/{milestoneId:guid}", async (
    Guid cycleId, Guid planId, Guid milestoneId, UpdatePipMilestoneRequest request,
    HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.UpdateMilestoneAsync(cycleId, planId, milestoneId, actorId.Value,
        GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/checkins", async (
    Guid cycleId, Guid planId, CreatePipCheckInRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AddCheckInAsync(cycleId, planId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/complete", async (
    Guid cycleId, Guid planId, PipDecisionRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CompleteAsync(cycleId, planId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/cancel", async (
    Guid cycleId, Guid planId, PipDecisionRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CancelAsync(cycleId, planId, actorId.Value, GetActorPermissions(ctx), request, ct));
});

app.Run();

public partial class Program { }
