using System.Security.Cryptography;
using System.Text;

using Contracts.Security;

using MassTransit;

using NotificationService.Consumers;
using NotificationService.Hubs;
using NotificationService.Services;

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
});

WebApplication app = builder.Build();

app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/health"))
    {
        await next();
        return;
    }

    string supplied = ctx.Request.Headers[InternalHeaders.GatewaySecret].ToString();
    bool valid = CryptographicOperations.FixedTimeEquals(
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
    string email = ctx.Request.Headers[InternalHeaders.UserEmail].ToString().Trim();
    return string.IsNullOrWhiteSpace(email) ? null : email;
}

app.MapGet("/api/notifications/me", (HttpContext ctx, InAppNotificationStore store) =>
{
    string? email = GetActorEmail(ctx);
    if (email is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    List<InAppNotificationDto> items = store.GetForUser(email);
    return Results.Ok(new
    {
        items,
        unreadCount = items.Count(x => !x.IsRead)
    });
});

app.MapPost("/api/notifications/{id:guid}/read", (Guid id, HttpContext ctx, InAppNotificationStore store) =>
{
    string? email = GetActorEmail(ctx);
    if (email is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return store.MarkRead(email, id) ? Results.NoContent() : Results.NotFound();
});

app.MapPost("/api/notifications/read-all", (HttpContext ctx, InAppNotificationStore store) =>
{
    string? email = GetActorEmail(ctx);
    if (email is null)
    {
        return Results.Json(new { error = "Unauthorized" }, statusCode: StatusCodes.Status401Unauthorized);
    }

    int marked = store.MarkAllRead(email);
    return Results.Ok(new { marked });
});

app.MapHub<NotificationHub>("/api/notifications/hub");

await app.RunAsync();

public partial class Program { }
