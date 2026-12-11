using System.Security.Cryptography;
using System.Text;
using Contracts.Security;
using MassTransit;
using NotificationService.Consumers;
using NotificationService.Hubs;
using NotificationService.Services;

var builder = WebApplication.CreateBuilder(args);

var internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");

builder.Services.AddSingleton<IEmailSender, MailKitEmailSender>();
builder.Services.AddSingleton<InAppNotificationStore>();
builder.Services.AddSignalR();

builder.Services.AddMassTransit(x =>
{
    x.AddConsumer<GoalSubmittedConsumer>();
    x.AddConsumer<GoalReviewedConsumer>();
    x.AddConsumer<GoalUnlockedConsumer>();
    x.AddConsumer<AppraisalNotificationConsumer>();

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
});

var app = builder.Build();

app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/health"))
    {
        await next();
        return;
    }

    var supplied = ctx.Request.Headers[InternalHeaders.GatewaySecret].ToString();
    var valid = CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(supplied),
        Encoding.UTF8.GetBytes(internalSecret));
    if (!valid)
    {
        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
        await ctx.Response.WriteAsJsonAsync(new { error = "Missing or invalid internal gateway secret." });
        return;
    }

    await next();
});

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "NotificationService", signalr = true }));

static string? GetActorEmail(HttpContext ctx)
{
    var email = ctx.Request.Headers[InternalHeaders.UserEmail].ToString().Trim();
    return string.IsNullOrWhiteSpace(email) ? null : email;
}

app.MapGet("/api/notifications/me", (HttpContext ctx, InAppNotificationStore store) =>
{
    var email = GetActorEmail(ctx);
    if (email is null)
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var items = store.GetForUser(email);
    return Results.Ok(new
    {
        items,
        unreadCount = items.Count(x => !x.IsRead)
    });
});

app.MapPost("/api/notifications/{id:guid}/read", (Guid id, HttpContext ctx, InAppNotificationStore store) =>
{
    var email = GetActorEmail(ctx);
    if (email is null)
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    return store.MarkRead(email, id) ? Results.NoContent() : Results.NotFound();
});

app.MapPost("/api/notifications/read-all", (HttpContext ctx, InAppNotificationStore store) =>
{
    var email = GetActorEmail(ctx);
    if (email is null)
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);

    var marked = store.MarkAllRead(email);
    return Results.Ok(new { marked });
});

app.MapHub<NotificationHub>("/api/notifications/hub");

await app.RunAsync();
