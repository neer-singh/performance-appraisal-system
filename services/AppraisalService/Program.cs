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
builder.Services.AddScoped<PipService>();

WebApplication app = builder.Build();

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

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "AppraisalService" }));

static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out StringValues val) && Guid.TryParse(val.ToString(), out Guid id)
        ? id
        : null;

static string GetActorName(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserName, out StringValues val) ? val.ToString() : "";

static IReadOnlyCollection<string> GetActorRoles(HttpContext ctx)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserRoles, out StringValues val))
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

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/me", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    ServiceResult<GoalPlanDto> res = await service.GetGoalPlanAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), ct);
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

    IReadOnlyCollection<string> roles = GetActorRoles(ctx);
    string primaryRole = roles.FirstOrDefault() ?? AppRoles.Employee;
    ServiceResult<GoalPlanDto> res = await service.SaveDraftAsync(cycleId, actorId.Value, primaryRole, GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/me/submit", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    IReadOnlyCollection<string> roles = GetActorRoles(ctx);
    string primaryRole = roles.FirstOrDefault() ?? AppRoles.Employee;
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

    ServiceResult<List<TeamGoalRowDto>> res = await service.GetTeamGoalsAsync(cycleId, actorId.Value, GetActorRoles(ctx), ct);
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

    ServiceResult<GoalPlanDto> res = await service.GetGoalPlanAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct);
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

    ServiceResult<List<AuditEventDto>> res = await service.GetTimelineAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct);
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
        cycleId, empId, actorId.Value, GetActorName(ctx), GetActorRoles(ctx), GetCorrelationId(ctx), request, ct);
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

    ServiceResult<GoalPlanDto> res = await service.LockAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), GetCorrelationId(ctx), ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/unlock", async (
    Guid cycleId,
    Guid empId,
    UnlockGoalPlanRequest request,
    IValidator<UnlockGoalPlanRequest> validator,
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

    ServiceResult<GoalPlanDto> res = await service.UnlockAsync(
        cycleId, empId, actorId.Value, GetActorName(ctx), GetActorRoles(ctx), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/competency-frameworks", async (
    Guid? departmentId, string? role, AppraisalReviewService service, CancellationToken ct) =>
    ToHttpResult(await service.GetFrameworksAsync(departmentId, role, ct)));

app.MapPost("/api/appraisals/competency-frameworks", async (
    SaveCompetencyFrameworkRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SaveFrameworkAsync(actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/me", async (
    Guid cycleId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetReviewAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetReviewAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPut("/api/appraisals/cycles/{cycleId:guid}/reviews/me/self", async (
    Guid cycleId, SaveSelfAppraisalRequest request, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    string role = GetActorRoles(ctx).FirstOrDefault() ?? AppRoles.Employee;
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

    string role = GetActorRoles(ctx).FirstOrDefault() ?? AppRoles.Employee;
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

    return ToHttpResult(await service.SubmitManagerReviewAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx),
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

    return ToHttpResult(await service.SubmitManagerReviewAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx),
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

    return ToHttpResult(await service.GetPrivateNotesAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/reviews/employee/{empId:guid}/calibrate", async (
    Guid cycleId, Guid empId, HttpContext ctx, AppraisalReviewService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CalibrateAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), GetCorrelationId(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/me/nominations", async (
    Guid cycleId, NominatePeersRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.NominateAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/employee/{empId:guid}/nominations", async (
    Guid cycleId, Guid empId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetNominationsForApprovalAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/me/nominations", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetMyNominationsAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/nominations/{nominationId:guid}/approve", async (
    Guid cycleId, Guid nominationId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.DecideNominationAsync(cycleId, nominationId, actorId.Value, GetActorRoles(ctx), true, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/nominations/{nominationId:guid}/reject", async (
    Guid cycleId, Guid nominationId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.DecideNominationAsync(cycleId, nominationId, actorId.Value, GetActorRoles(ctx), false, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/feedback/nominations/{nominationId:guid}/response", async (
    Guid cycleId, Guid nominationId, SubmitPeerFeedbackRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.SubmitPeerFeedbackAsync(cycleId, nominationId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/me/aggregate", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetPeerAggregateAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/feedback/me/invitations", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetMyPeerInvitationsAsync(cycleId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions", async (
    Guid cycleId, CreateCalibrationSessionRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CreateCalibrationSessionAsync(cycleId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationSessionsAsync(cycleId, GetActorRoles(ctx), ct));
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
        GetActorRoles(ctx), GetCorrelationId(ctx), request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions/{sessionId:guid}", async (
    Guid cycleId, Guid sessionId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationAsync(cycleId, sessionId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/calibration/sessions/{sessionId:guid}/employees/{empId:guid}/audit", async (
    Guid cycleId, Guid sessionId, Guid empId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCalibrationAuditAsync(cycleId, sessionId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/compensation/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, CompensationRecommendationRequest request, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.RecommendCompensationAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), request, ct));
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
        GetActorRoles(ctx), "manager", request, ct));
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
        GetActorRoles(ctx), "admin", request, ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/compensation", async (
    Guid cycleId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCycleCompensationAsync(cycleId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/compensation/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, Phase3Service service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetCompensationAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/pip/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.GetEmployeePlansAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, CreatePipRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CreateAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/acknowledge", async (
    Guid cycleId, Guid planId, PipAcknowledgementRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AcknowledgeAsync(cycleId, planId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/hr-cosign", async (
    Guid cycleId, Guid planId, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CosignAsync(cycleId, planId, actorId.Value, GetActorRoles(ctx), ct));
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
        GetActorRoles(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/checkins", async (
    Guid cycleId, Guid planId, CreatePipCheckInRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.AddCheckInAsync(cycleId, planId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/complete", async (
    Guid cycleId, Guid planId, PipDecisionRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CompleteAsync(cycleId, planId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/pip/{planId:guid}/cancel", async (
    Guid cycleId, Guid planId, PipDecisionRequest request, HttpContext ctx, PipService service, CancellationToken ct) =>
{
    Guid? actorId = GetActorId(ctx);
    if (actorId is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return ToHttpResult(await service.CancelAsync(cycleId, planId, actorId.Value, GetActorRoles(ctx), request, ct));
});

app.Run();

public partial class Program { }
