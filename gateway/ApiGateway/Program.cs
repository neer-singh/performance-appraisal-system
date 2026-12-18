using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Threading.RateLimiting;

using ApiGateway.Security;

using Contracts.Security;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

using Yarp.ReverseProxy.Transforms;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
});

string? internalSecret = builder.Configuration["InternalGateway:Secret"];
if (string.IsNullOrWhiteSpace(internalSecret))
{
    throw new InvalidOperationException("InternalGateway:Secret must be configured.");
}

string authMode = builder.Configuration["AuthMode"] ?? "HardcodedSwitcher";
var tokenService = new JwtSessionTokenService(builder.Configuration, builder.Environment);
var revocationCache = new SessionRevocationCache();
builder.Services.AddSingleton(tokenService);
builder.Services.AddSingleton<LoginThrottle>();
builder.Services.AddSingleton(revocationCache);
builder.Services.AddScoped<ISessionStore, OrgHttpSessionStore>();
builder.Services.AddSingleton(new SessionLiveness(TimeProvider.System));
builder.Services.AddSingleton<PermissionLookup>(sp => new PermissionLookup(
    sp.GetRequiredService<IHttpClientFactory>(), sp.GetRequiredService<IConfiguration>(), TimeProvider.System));
builder.Services.AddSingleton<Microsoft.AspNetCore.Authorization.IAuthorizationHandler, PermissionHandler>();

const string smartScheme = "SmartAuth";
const string gatewayJwtScheme = "GatewayJwt";

AuthenticationBuilder authBuilder;
if (builder.Environment.IsDevelopment() &&
    (string.Equals(authMode, "HardcodedSwitcher", StringComparison.OrdinalIgnoreCase) ||
     string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase)))
{
    authBuilder = builder.Services.AddAuthentication(options =>
    {
        options.DefaultScheme = smartScheme;
        options.DefaultChallengeScheme = smartScheme;
    });

    if (string.Equals(authMode, "HardcodedSwitcher", StringComparison.OrdinalIgnoreCase))
    {
        builder.Services.AddScoped<IUserIdentityResolver, HeaderUserIdentityResolver>();
        authBuilder.AddScheme<AuthenticationSchemeOptions, PluggableIdentityHandler>("PluggableIdentity", _ => { });
    }

    authBuilder.AddPolicyScheme(smartScheme, smartScheme, options =>
    {
        options.ForwardDefaultSelector = ctx =>
        {
            string authHeader = ctx.Request.Headers.Authorization.ToString();
            bool hasBearer = authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
            bool hasHubToken = ctx.Request.Path.StartsWithSegments("/api/notifications/hub", StringComparison.OrdinalIgnoreCase) &&
                               !string.IsNullOrWhiteSpace(ctx.Request.Query["access_token"]);
            if (hasBearer || hasHubToken)
            {
                return gatewayJwtScheme;
            }

            return string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase)
                ? gatewayJwtScheme
                : "PluggableIdentity";
        };
    });
}
else
{
    if (!string.Equals(authMode, "CloudflareAccess", StringComparison.OrdinalIgnoreCase) &&
        !string.Equals(authMode, EntraIdSettings.Mode, StringComparison.OrdinalIgnoreCase) &&
        !string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase))
    {
        throw new InvalidOperationException("JwtToken, CloudflareAccess or EntraId authentication is required outside Development.");
    }

    JwtSessionTokenService.ValidateStrongSecret(internalSecret, "InternalGateway:Secret");

    if (string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase))
    {
        JwtSessionTokenService.ValidateStrongSecret(builder.Configuration["Auth:JwtSigningKey"], "Auth:JwtSigningKey");
        authBuilder = builder.Services.AddAuthentication(options =>
        {
            options.DefaultScheme = smartScheme;
            options.DefaultChallengeScheme = smartScheme;
        });
        authBuilder.AddPolicyScheme(smartScheme, smartScheme, options =>
        {
            options.ForwardDefaultSelector = _ => gatewayJwtScheme;
        });
    }
    else if (string.Equals(authMode, EntraIdSettings.Mode, StringComparison.OrdinalIgnoreCase))
    {
        var entra = EntraIdSettings.FromConfiguration(builder.Configuration);
        builder.Services.AddSingleton(entra);
        builder.Services.AddScoped<EntraIdJwtBearerEvents>();
        authBuilder = builder.Services.AddAuthentication(options =>
        {
            options.DefaultScheme = smartScheme;
            options.DefaultChallengeScheme = smartScheme;
        });
        authBuilder.AddJwtBearer(EntraIdSettings.Scheme, options =>
        {
            options.IncludeErrorDetails = false;
            options.Authority = entra.Authority;
            options.TokenValidationParameters = new Microsoft.IdentityModel.Tokens.TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuers = entra.Issuers,
                ValidateAudience = true,
                ValidAudiences = entra.Audiences,
                ValidateLifetime = true,
                RequireExpirationTime = true,
                ValidateIssuerSigningKey = true,
                ClockSkew = TimeSpan.FromSeconds(tokenService.Policy.ClockSkewSeconds)
            };
            options.EventsType = typeof(EntraIdJwtBearerEvents);
        });
        authBuilder.AddPolicyScheme(smartScheme, smartScheme, options =>
        {
            options.ForwardDefaultSelector = ctx =>
            {
                string authHeader = ctx.Request.Headers.Authorization.ToString();
                string? token = authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                    ? authHeader["Bearer ".Length..].Trim()
                    : ctx.Request.Path.StartsWithSegments("/api/notifications/hub", StringComparison.OrdinalIgnoreCase)
                        ? ctx.Request.Query["access_token"].ToString()
                        : null;
                return entra.LooksLikeEntraToken(token) ? EntraIdSettings.Scheme : gatewayJwtScheme;
            };
        });
    }
    else
    {
        string issuer = builder.Configuration["Cloudflare:Issuer"]?.TrimEnd('/')
            ?? throw new InvalidOperationException("Cloudflare:Issuer must be configured for Cloudflare Access authentication.");
        if (!Uri.TryCreate(issuer, UriKind.Absolute, out Uri? issuerUri) ||
            issuerUri.Scheme != Uri.UriSchemeHttps ||
            issuerUri.Port != 443 ||
            !string.IsNullOrEmpty(issuerUri.UserInfo) ||
            !issuerUri.Host.EndsWith(".cloudflareaccess.com", StringComparison.OrdinalIgnoreCase) ||
            issuerUri.AbsolutePath != "/" ||
            !string.IsNullOrEmpty(issuerUri.Query) ||
            !string.IsNullOrEmpty(issuerUri.Fragment))
        {
            throw new InvalidOperationException("Cloudflare:Issuer must be an HTTPS Cloudflare Access team domain.");
        }

        string audience = builder.Configuration["Cloudflare:Audience"]?.Trim()
            ?? throw new InvalidOperationException("Cloudflare:Audience must be configured for Cloudflare Access authentication.");
        if (audience.Length == 0)
        {
            throw new InvalidOperationException("Cloudflare:Audience cannot be empty.");
        }

        string certsUri = $"{issuer}/cdn-cgi/access/certs";
        builder.Services.AddScoped<CloudflareAccessJwtBearerEvents>();
        authBuilder = builder.Services.AddAuthentication(options =>
        {
            options.DefaultScheme = smartScheme;
            options.DefaultChallengeScheme = smartScheme;
        });
        authBuilder.AddJwtBearer(JwtBearerDefaults.AuthenticationScheme, options =>
        {
            options.IncludeErrorDetails = false;
            options.ConfigurationManager = new ConfigurationManager<OpenIdConnectConfiguration>(
                certsUri,
                new CloudflareJwksConfigurationRetriever(issuer),
                new HttpDocumentRetriever { RequireHttps = true });
            options.TokenValidationParameters = new Microsoft.IdentityModel.Tokens.TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = issuer,
                ValidateAudience = true,
                ValidAudience = audience,
                ValidateLifetime = true,
                RequireExpirationTime = true,
                ValidateIssuerSigningKey = true,
                ClockSkew = TimeSpan.FromSeconds(tokenService.Policy.ClockSkewSeconds)
            };
            options.EventsType = typeof(CloudflareAccessJwtBearerEvents);
        });
        authBuilder.AddPolicyScheme(smartScheme, smartScheme, options =>
        {
            options.ForwardDefaultSelector = ctx =>
            {
                bool hasCfJwt = !string.IsNullOrWhiteSpace(ctx.Request.Headers["Cf-Access-Jwt-Assertion"]) ||
                                !string.IsNullOrWhiteSpace(ctx.Request.Cookies["CF_Authorization"]);
                string authHeader = ctx.Request.Headers.Authorization.ToString();
                bool hasBearer = authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
                bool hasHubToken = ctx.Request.Path.StartsWithSegments("/api/notifications/hub", StringComparison.OrdinalIgnoreCase) &&
                                   !string.IsNullOrWhiteSpace(ctx.Request.Query["access_token"]);
                if ((hasBearer || hasHubToken) && !hasCfJwt)
                {
                    return gatewayJwtScheme;
                }

                return hasCfJwt ? JwtBearerDefaults.AuthenticationScheme : gatewayJwtScheme;
            };
        });
    }
}

authBuilder.AddJwtBearer(gatewayJwtScheme, options =>
{
    options.IncludeErrorDetails = false;
    options.TokenValidationParameters = tokenService.CreateValidationParameters();
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            PathString path = context.HttpContext.Request.Path;
            string accessToken = context.Request.Query["access_token"].ToString();
            if (!string.IsNullOrWhiteSpace(accessToken) &&
                path.StartsWithSegments("/api/notifications/hub", StringComparison.OrdinalIgnoreCase))
            {
                context.Token = accessToken;
            }

            return Task.CompletedTask;
        },
        OnTokenValidated = async context =>
        {
            string? jti = context.Principal?.FindFirstValue(JwtRegisteredClaimNames.Jti);
            Guid? sid = Guid.TryParse(context.Principal?.FindFirstValue("sid"), out Guid parsedSid)
                ? parsedSid
                : null;
            if (revocationCache.IsRevoked(jti, sid))
            {
                context.Fail("Access token has been revoked.");
                return;
            }

            IServiceProvider services = context.HttpContext.RequestServices;
            if (sid is Guid sessionId && string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase) &&
                !await services.GetRequiredService<SessionLiveness>().IsActiveAsync(
                    sessionId, services.GetRequiredService<ISessionStore>(), context.HttpContext.RequestAborted))
            {
                context.Fail("Session is no longer active.");
                return;
            }

            string? rawAuthTime = context.Principal?.FindFirstValue("auth_time");
            if (long.TryParse(rawAuthTime, out long authTimeEpoch))
            {
                var authTime = DateTimeOffset.FromUnixTimeSeconds(authTimeEpoch);
                if (authTime.AddHours(tokenService.Policy.AbsoluteTimeoutHours) <= DateTimeOffset.UtcNow)
                {
                    context.Fail("Session exceeded maximum absolute lifetime.");
                }
            }
        }
    };
});

string orgBaseAddress = builder.Configuration["ReverseProxy:Clusters:org-cluster:Destinations:primary:Address"]
                     ?? "http://localhost:5001";

builder.Services.AddHttpClient("OrgInternal", client =>
{
    client.BaseAddress = new Uri(orgBaseAddress);
    client.Timeout = TimeSpan.FromSeconds(5);
});

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("AuthenticatedUser", policy => policy.RequireRole(AppRoles.Admin, AppRoles.Manager, AppRoles.Employee))
    .AddPolicy("AccessRequestUser", policy => policy.RequireRole(AppRoles.Admin, AppRoles.Manager, AppRoles.Employee, AppRoles.Pending))
    .AddPolicy("AnalyticsRead", policy => policy.Requirements.Add(new PermissionRequirement("analytics.read")));

string[] allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                     ?? (builder.Environment.IsDevelopment()
                         ? ["http://localhost:5173", "http://127.0.0.1:5173"]
                         : []);

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials()
                .WithExposedHeaders(InternalHeaders.CorrelationId);
        }
        else
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .WithExposedHeaders(InternalHeaders.CorrelationId);
        }
    });
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // One bucket per signed-in user, so one busy person cannot lock everyone else out.
    options.AddPolicy("GatewayLimit", http => RateLimitPartition.GetFixedWindowLimiter(
        http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? http.User.FindFirstValue("sub") ?? ClientAddress(http),
        _ => new FixedWindowRateLimiterOptions { Window = TimeSpan.FromMinutes(1), PermitLimit = 600, QueueLimit = 10 }));
    // Sign-in is limited per client address (nginx sets X-Real-IP).
    options.AddPolicy("AuthEndpointLimit", http => RateLimitPartition.GetFixedWindowLimiter(
        ClientAddress(http),
        _ => new FixedWindowRateLimiterOptions { Window = TimeSpan.FromMinutes(1), PermitLimit = 30, QueueLimit = 2 }));
});

static string ClientAddress(HttpContext http) =>
    http.Request.Headers["X-Real-IP"].FirstOrDefault()
    ?? http.Connection.RemoteIpAddress?.ToString()
    ?? "unknown";

builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"))
    .AddTransforms(transformBuilderContext =>
    {
        transformBuilderContext.AddRequestTransform(async transformContext =>
        {
            HttpRequestHeaders headers = transformContext.ProxyRequest.Headers;
            // Strip any client-supplied internal/identity headers to prevent spoofing
            headers.Remove(InternalHeaders.GatewaySecret);
            headers.Remove(InternalHeaders.UserId);
            headers.Remove(InternalHeaders.UserRoles);
            headers.Remove(InternalHeaders.UserPermissions);
            headers.Remove(InternalHeaders.UserEmail);
            headers.Remove(InternalHeaders.UserName);
            headers.Remove(InternalHeaders.CorrelationId);
            headers.Remove("Cf-Access-Jwt-Assertion");
            headers.Remove("Authorization");

            headers.TryAddWithoutValidation(InternalHeaders.GatewaySecret, internalSecret);
            headers.TryAddWithoutValidation(InternalHeaders.CorrelationId, transformContext.HttpContext.TraceIdentifier);

            ClaimsPrincipal user = transformContext.HttpContext.User;
            if (user.Identity?.IsAuthenticated == true)
            {
                string userId = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub") ?? string.Empty;
                IEnumerable<string> roles = user.FindAll(ClaimTypes.Role).Select(c => c.Value).Distinct();
                string email = user.FindFirstValue(ClaimTypes.Email) ?? string.Empty;
                string name = user.FindFirstValue(ClaimTypes.Name) ?? string.Empty;

                headers.TryAddWithoutValidation(InternalHeaders.UserId, userId);
                headers.TryAddWithoutValidation(InternalHeaders.UserRoles, string.Join(",", roles));
                IReadOnlyList<string> keys = await transformContext.HttpContext.RequestServices
                    .GetRequiredService<PermissionLookup>().KeysAsync(userId, transformContext.HttpContext.RequestAborted);
                headers.TryAddWithoutValidation(InternalHeaders.UserPermissions, string.Join(",", keys));
                headers.TryAddWithoutValidation(InternalHeaders.UserEmail, email);
                headers.TryAddWithoutValidation(InternalHeaders.UserName, name);
            }
        });
    });

WebApplication app = builder.Build();

app.UseCors("FrontendPolicy");

app.Use(async (ctx, next) =>
{
    // Never allow external access to internal endpoints
    if (ctx.Request.Path.StartsWithSegments("/internal", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    ctx.Response.Headers[InternalHeaders.CorrelationId] = ctx.TraceIdentifier;
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers.XFrameOptions = "DENY";
    ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    if (!app.Environment.IsDevelopment())
    {
        ctx.Response.Headers.StrictTransportSecurity = "max-age=31536000; includeSubDomains";
    }

    await next();
});

app.UseAuthentication();
// After authentication, so the limiter can see who is calling.
app.UseRateLimiter();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "ApiGateway", authMode }));
app.MapGatewayAuthEndpoints(authMode);

app.MapReverseProxy().RequireRateLimiting("GatewayLimit");

app.Run();

public partial class Program { }
