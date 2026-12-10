using System.Security.Claims;
using System.Threading.RateLimiting;
using ApiGateway.Security;
using Contracts.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using Yarp.ReverseProxy.Transforms;

var builder = WebApplication.CreateBuilder(args);

var devAuthEnabled = builder.Configuration.GetValue<bool>("DevAuth:Enabled");
if (devAuthEnabled && !builder.Environment.IsDevelopment())
{
    throw new InvalidOperationException("SECURITY VIOLATION: DevAuth:Enabled cannot be true outside Development environment.");
}

var internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
{
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");
}

var orgBaseAddress = builder.Configuration["ReverseProxy:Clusters:org-cluster:Destinations:primary:Address"]
                     ?? "http://localhost:5001";

builder.Services.AddHttpClient("OrgInternal", client =>
{
    client.BaseAddress = new Uri(orgBaseAddress);
    client.Timeout = TimeSpan.FromSeconds(5);
});

var authBuilder = builder.Services.AddAuthentication(options =>
{
    options.DefaultScheme = "SmartScheme";
    options.DefaultChallengeScheme = "SmartScheme";
})
.AddPolicyScheme("SmartScheme", "JWT or DevAuth", options =>
{
    options.ForwardDefaultSelector = context =>
    {
        var hasBearer = context.Request.Headers.Authorization.ToString()
            .StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
        if (hasBearer)
        {
            return JwtBearerDefaults.AuthenticationScheme;
        }
        return devAuthEnabled ? "DevAuth" : JwtBearerDefaults.AuthenticationScheme;
    };
})
.AddJwtBearer(JwtBearerDefaults.AuthenticationScheme, options =>
{
    var audience = builder.Configuration["Authentication:Audience"];
    options.Authority = builder.Configuration["Authentication:Authority"];
    options.Audience = audience;
    options.RequireHttpsMetadata = builder.Configuration.GetValue<bool>("Authentication:RequireHttpsMetadata", true);
    var validIssuers = builder.Configuration.GetSection("Authentication:ValidIssuers").Get<string[]>();
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuers = validIssuers is { Length: > 0 } ? validIssuers : null,
        ValidateAudience = true,
        ValidAudiences = string.IsNullOrWhiteSpace(audience) ? null : [audience, $"api://{audience}"],
        RoleClaimType = ClaimTypes.Role,
        NameClaimType = "sub"
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = ctx =>
        {
            // Map Keycloak realm_access roles AND Microsoft Entra ID "roles" claims into ClaimTypes.Role
            if (ctx.Principal?.Identity is ClaimsIdentity identity)
            {
                foreach (var roleClaim in ctx.Principal.FindAll("roles").ToList())
                {
                    if (!string.IsNullOrWhiteSpace(roleClaim.Value) && !identity.HasClaim(ClaimTypes.Role, roleClaim.Value))
                    {
                        identity.AddClaim(new Claim(ClaimTypes.Role, roleClaim.Value));
                    }
                }

                var realmAccess = ctx.Principal.FindFirst("realm_access")?.Value;
                if (!string.IsNullOrWhiteSpace(realmAccess))
                {
                    using var doc = System.Text.Json.JsonDocument.Parse(realmAccess);
                    if (doc.RootElement.TryGetProperty("roles", out var rolesEl) && rolesEl.ValueKind == System.Text.Json.JsonValueKind.Array)
                    {
                        foreach (var r in rolesEl.EnumerateArray())
                        {
                            var roleName = r.GetString();
                            if (!string.IsNullOrWhiteSpace(roleName) && !identity.HasClaim(ClaimTypes.Role, roleName))
                            {
                                identity.AddClaim(new Claim(ClaimTypes.Role, roleName));
                            }
                        }
                    }
                }
            }
            return Task.CompletedTask;
        }
    };
});

if (devAuthEnabled)
{
    authBuilder.AddScheme<DevAuthOptions, DevAuthHandler>("DevAuth", opts => opts.Enabled = true);
}

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("AuthenticatedUser", policy => policy.RequireAuthenticatedUser())
    .AddPolicy("ManagerOrHr", policy => policy.RequireRole(AppRoles.Hr, AppRoles.L1Manager, AppRoles.L2Manager));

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

// Block dev-users route unless DevAuth is explicitly enabled
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/api/org/dev-users", StringComparison.OrdinalIgnoreCase) && !devAuthEnabled)
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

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
app.UseMiddleware<CompanyDomainMiddleware>();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "ApiGateway", devAuthEnabled }));

app.MapReverseProxy().RequireRateLimiting("GatewayLimit");

app.Run();
