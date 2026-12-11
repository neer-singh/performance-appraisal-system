using System.Security.Claims;
using System.Threading.RateLimiting;
using ApiGateway.Security;
using Contracts.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.RateLimiting;
using Yarp.ReverseProxy.Transforms;

var builder = WebApplication.CreateBuilder(args);

var internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
{
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");
}
var authMode = builder.Configuration["AuthMode"] ?? "HardcodedSwitcher";
if (!builder.Environment.IsDevelopment())
{
    if (string.Equals(authMode, "HardcodedSwitcher", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException("HardcodedSwitcher identity is only permitted in Development.");
    if (string.Equals(internalSecret, "dev-gateway-secret-change-in-prod", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException("The default development internal gateway secret is not permitted outside Development.");
}

var orgBaseAddress = builder.Configuration["ReverseProxy:Clusters:org-cluster:Destinations:primary:Address"]
                     ?? "http://localhost:5001";

builder.Services.AddHttpClient("OrgInternal", client =>
{
    client.BaseAddress = new Uri(orgBaseAddress);
    client.Timeout = TimeSpan.FromSeconds(5);
});

// Single pluggable auth seam: replace HeaderUserIdentityResolver when adding SSO or Email Magic-Link later
builder.Services.AddScoped<IUserIdentityResolver, HeaderUserIdentityResolver>();

builder.Services.AddAuthentication("PluggableIdentity")
    .AddScheme<AuthenticationSchemeOptions, PluggableIdentityHandler>("PluggableIdentity", _ => { });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("AuthenticatedUser", policy => policy.RequireAuthenticatedUser())
    .AddPolicy("ManagerOrAdmin", policy => policy.RequireRole(AppRoles.Admin, AppRoles.Manager));

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                     ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedHeaders(InternalHeaders.CorrelationId);
    });
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("GatewayLimit", limiter =>
    {
        limiter.Window = TimeSpan.FromMinutes(1);
        limiter.PermitLimit = 180;
        limiter.QueueLimit = 10;
        limiter.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
    });
});

builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"))
    .AddTransforms(transformBuilderContext =>
    {
        transformBuilderContext.AddRequestTransform(transformContext =>
        {
            var headers = transformContext.ProxyRequest.Headers;
            // Strip any client-supplied internal/identity headers to prevent spoofing
            headers.Remove(InternalHeaders.GatewaySecret);
            headers.Remove(InternalHeaders.UserId);
            headers.Remove(InternalHeaders.UserRoles);
            headers.Remove(InternalHeaders.UserEmail);
            headers.Remove(InternalHeaders.UserName);
            headers.Remove(InternalHeaders.CorrelationId);

            headers.TryAddWithoutValidation(InternalHeaders.GatewaySecret, internalSecret);
            headers.TryAddWithoutValidation(InternalHeaders.CorrelationId, transformContext.HttpContext.TraceIdentifier);

            var user = transformContext.HttpContext.User;
            if (user.Identity?.IsAuthenticated == true)
            {
                var userId = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub") ?? string.Empty;
                var roles = user.FindAll(ClaimTypes.Role).Select(c => c.Value).Distinct();
                var email = user.FindFirstValue(ClaimTypes.Email) ?? string.Empty;
                var name = user.FindFirstValue(ClaimTypes.Name) ?? string.Empty;

                headers.TryAddWithoutValidation(InternalHeaders.UserId, userId);
                headers.TryAddWithoutValidation(InternalHeaders.UserRoles, string.Join(",", roles));
                headers.TryAddWithoutValidation(InternalHeaders.UserEmail, email);
                headers.TryAddWithoutValidation(InternalHeaders.UserName, name);
            }

            return ValueTask.CompletedTask;
        });
    });

var app = builder.Build();

app.UseCors("FrontendPolicy");
app.UseRateLimiter();

app.Use(async (ctx, next) =>
{
    // Never allow external access to internal endpoints
    if (ctx.Request.Path.StartsWithSegments("/internal", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    ctx.Response.Headers[InternalHeaders.CorrelationId] = ctx.TraceIdentifier;
    await next();
});

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "ApiGateway", authMode = "HardcodedSwitcher" }));

app.MapReverseProxy().RequireRateLimiting("GatewayLimit");

app.Run();
