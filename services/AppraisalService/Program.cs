using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Middleware;
using AppraisalService.Services;
using AppraisalService.Validators;
using Contracts.Security;
using FluentValidation;
using MassTransit;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppraisalDbContext>((sp, options) =>
{
    var cfg = sp.GetRequiredService<IConfiguration>();
    if (cfg.GetValue<bool>("UseInMemoryDb"))
        options.UseInMemoryDatabase("appraisal_test_db");
    else
        options.UseNpgsql(cfg.GetConnectionString("AppraisalDb"));
});

builder.Services.AddValidatorsFromAssemblyContaining<SaveGoalPlanValidator>();

var orgUrl = builder.Configuration["Services:OrgServiceUrl"] ?? "http://localhost:5001";
builder.Services.AddHttpClient<IOrgClient, OrgClient>(client =>
{
    client.BaseAddress = new Uri(orgUrl);
    client.Timeout = TimeSpan.FromSeconds(5);
});

var useInMemoryBus = builder.Configuration.GetValue<bool>("UseInMemoryBus");
builder.Services.AddMassTransit(x =>
{
    if (useInMemoryBus)
    {
        x.UsingInMemory((context, cfg) => cfg.ConfigureEndpoints(context));
    }
    else
    {
        x.UsingRabbitMq((context, cfg) =>
        {
            var host = builder.Configuration["RabbitMq:Host"] ?? "localhost";
            var user = builder.Configuration["RabbitMq:Username"] ?? "guest";
            var pass = builder.Configuration["RabbitMq:Password"] ?? "guest";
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

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppraisalDbContext>();
    if (!app.Configuration.GetValue<bool>("UseInMemoryDb"))
    {
        await db.Database.EnsureCreatedAsync();
    }
    await AppraisalSeedData.SeedAsync(db);
}

app.UseMiddleware<InternalGatewayMiddleware>();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "AppraisalService" }));

static Guid? GetActorId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserId, out var val) && Guid.TryParse(val.ToString(), out var id)
        ? id
        : null;

static string GetActorName(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.UserName, out var val) ? val.ToString() : "";

static IReadOnlyCollection<string> GetActorRoles(HttpContext ctx)
{
    if (!ctx.Request.Headers.TryGetValue(InternalHeaders.UserRoles, out var val))
        return [];
    return val.ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

static string GetCorrelationId(HttpContext ctx) =>
    ctx.Request.Headers.TryGetValue(InternalHeaders.CorrelationId, out var val) && !string.IsNullOrWhiteSpace(val.ToString())
        ? val.ToString()
        : ctx.TraceIdentifier;

static IResult ToHttpResult<T>(ServiceResult<T> result)
{
    if (result.Success) return Results.Ok(result.Data);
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
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    var res = await service.GetGoalPlanAsync(cycleId, actorId.Value, actorId.Value, GetActorRoles(ctx), ct);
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
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
        return Results.ValidationProblem(validation.ToDictionary());

    var roles = GetActorRoles(ctx);
    var primaryRole = roles.FirstOrDefault() ?? AppRoles.Employee;
    var res = await service.SaveDraftAsync(cycleId, actorId.Value, primaryRole, GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/me/submit", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var roles = GetActorRoles(ctx);
    var primaryRole = roles.FirstOrDefault() ?? AppRoles.Employee;
    var res = await service.SubmitAsync(cycleId, actorId.Value, primaryRole, GetCorrelationId(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/team", async (
    Guid cycleId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var res = await service.GetTeamGoalsAsync(cycleId, actorId.Value, GetActorRoles(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var res = await service.GetGoalPlanAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct);
    return ToHttpResult(res);
});

app.MapGet("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/timeline", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var res = await service.GetTimelineAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), ct);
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
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
        return Results.ValidationProblem(validation.ToDictionary());

    var res = await service.ReviewAsync(
        cycleId, empId, actorId.Value, GetActorName(ctx), GetActorRoles(ctx), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.MapPost("/api/appraisals/cycles/{cycleId:guid}/goals/employee/{empId:guid}/lock", async (
    Guid cycleId, Guid empId, HttpContext ctx, GoalAppService service, CancellationToken ct) =>
{
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var res = await service.LockAsync(cycleId, empId, actorId.Value, GetActorRoles(ctx), GetCorrelationId(ctx), ct);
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
    var actorId = GetActorId(ctx);
    if (actorId is null) return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var validation = await validator.ValidateAsync(request, ct);
    if (!validation.IsValid)
        return Results.ValidationProblem(validation.ToDictionary());

    var res = await service.UnlockAsync(
        cycleId, empId, actorId.Value, GetActorName(ctx), GetActorRoles(ctx), GetCorrelationId(ctx), request, ct);
    return ToHttpResult(res);
});

app.Run();

public partial class Program { }
