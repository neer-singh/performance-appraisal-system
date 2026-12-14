using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

using Contracts.Security;

namespace ApiGateway.Security;

public sealed record DevLoginRequest(Guid UserId);

public sealed record PasswordLoginRequest(string? Username, string? Password);

public sealed record AuthUserSummary(Guid Id, string FullName, string Email, string Role);

public sealed record AuthSessionResponse(
    string AccessToken,
    int ExpiresInSeconds,
    int IdleTimeoutSeconds,
    DateTime AbsoluteExpiresAtUtc,
    AuthUserSummary User);

public sealed record GatewaySessionTicket(
    Guid SessionId,
    Guid UserId,
    string Email,
    string FullName,
    string Role,
    string RefreshToken,
    DateTime IssuedAtUtc,
    DateTime IdleExpiresAtUtc,
    DateTime AbsoluteExpiresAtUtc);

public sealed record GatewayRevokeRequest(
    Guid? SessionId,
    string? RefreshToken,
    bool RevokeAllForUser,
    Guid? UserId,
    string? Email,
    string? Reason);

public interface ISessionStore
{
    Task<ResolvedIdentity?> GetActiveUserByIdAsync(Guid userId, CancellationToken ct);
    Task<ResolvedIdentity?> GetActiveUserByEmailAsync(string email, CancellationToken ct);
    Task<GatewaySessionTicket?> IssueSessionAsync(ResolvedIdentity user, AuthPolicyOptions policy, CancellationToken ct);
    Task<GatewaySessionTicket?> RotateSessionAsync(string refreshToken, AuthPolicyOptions policy, CancellationToken ct);
    Task<List<Guid>> RevokeSessionAsync(GatewayRevokeRequest request, CancellationToken ct);
    Task<bool> IsSessionActiveAsync(Guid sessionId, CancellationToken ct);
}

/// <summary>
/// Persists gateway auth sessions and rotating refresh tokens through OrgService internal endpoints.
/// </summary>
public sealed class OrgHttpSessionStore(IHttpClientFactory httpClientFactory, IConfiguration configuration) : ISessionStore
{
    private string GatewaySecret =>
        configuration["InternalGateway:Secret"]
        ?? throw new InvalidOperationException("InternalGateway:Secret missing");

    public async Task<ResolvedIdentity?> GetActiveUserByIdAsync(Guid userId, CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(HttpMethod.Get, $"/internal/users/{userId}");
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<ResolvedIdentity>(cancellationToken: ct);
    }

    public async Task<ResolvedIdentity?> GetActiveUserByEmailAsync(string email, CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(
            HttpMethod.Get,
            $"/internal/users/by-email?email={Uri.EscapeDataString(email)}");
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<ResolvedIdentity>(cancellationToken: ct);
    }

    public async Task<GatewaySessionTicket?> IssueSessionAsync(
        ResolvedIdentity user,
        AuthPolicyOptions policy,
        CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(HttpMethod.Post, "/internal/auth/sessions");
        req.Content = JsonContent.Create(new
        {
            userId = user.Id,
            email = user.Email,
            fullName = user.FullName,
            role = user.Role,
            idleTimeoutMinutes = policy.IdleTimeoutMinutes,
            absoluteTimeoutHours = policy.AbsoluteTimeoutHours
        });
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<GatewaySessionTicket>(cancellationToken: ct);
    }

    public async Task<GatewaySessionTicket?> RotateSessionAsync(
        string refreshToken,
        AuthPolicyOptions policy,
        CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(HttpMethod.Post, "/internal/auth/sessions/refresh");
        req.Content = JsonContent.Create(new
        {
            refreshToken,
            idleTimeoutMinutes = policy.IdleTimeoutMinutes
        });
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<GatewaySessionTicket>(cancellationToken: ct);
    }

    public async Task<List<Guid>> RevokeSessionAsync(GatewayRevokeRequest request, CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(HttpMethod.Post, "/internal/auth/sessions/revoke");
        req.Content = JsonContent.Create(request);
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return [];
        }

        RevokedSessionsPayload? payload = await resp.Content.ReadFromJsonAsync<RevokedSessionsPayload>(cancellationToken: ct);
        return payload?.RevokedSessionIds ?? [];
    }

    public async Task<bool> IsSessionActiveAsync(Guid sessionId, CancellationToken ct)
    {
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using HttpRequestMessage req = CreateInternalRequest(HttpMethod.Get, $"/internal/auth/sessions/{sessionId}/status");
        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (resp.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }

        if (!resp.IsSuccessStatusCode)
        {
            return false;
        }

        SessionStatusPayload? payload = await resp.Content.ReadFromJsonAsync<SessionStatusPayload>(cancellationToken: ct);
        return payload?.Active == true;
    }

    private HttpRequestMessage CreateInternalRequest(HttpMethod method, string path)
    {
        var req = new HttpRequestMessage(method, path);
        req.Headers.Add(InternalHeaders.GatewaySecret, GatewaySecret);
        return req;
    }

    private sealed record RevokedSessionsPayload(List<Guid> RevokedSessionIds);
    private sealed record SessionStatusPayload(bool Active);
}

public static class GatewayAuthEndpoints
{
    public static void MapGatewayAuthEndpoints(this WebApplication app, string authMode)
    {
        RouteGroupBuilder group = app.MapGroup("/api/auth").RequireRateLimiting("AuthEndpointLimit");

        group.MapGet("/policy", (JwtSessionTokenService tokens) =>
        {
            return Results.Ok(new
            {
                authMode,
                accessTokenMinutes = tokens.Policy.AccessTokenMinutes,
                idleTimeoutMinutes = tokens.Policy.IdleTimeoutMinutes,
                absoluteTimeoutHours = tokens.Policy.AbsoluteTimeoutHours,
                clockSkewSeconds = tokens.Policy.ClockSkewSeconds
            });
        }).AllowAnonymous();

        group.MapPost("/dev-login", async (
            HttpContext ctx,
            DevLoginRequest request,
            ISessionStore sessionStore,
            JwtSessionTokenService tokenService,
            IHostEnvironment environment,
            CancellationToken ct) =>
        {
            if (!environment.IsDevelopment() ||
                !string.Equals(authMode, "HardcodedSwitcher", StringComparison.OrdinalIgnoreCase))
            {
                return Results.NotFound();
            }

            if (request.UserId == Guid.Empty)
            {
                return Results.BadRequest(new { error = "Valid userId is required." });
            }

            ResolvedIdentity? user = await sessionStore.GetActiveUserByIdAsync(request.UserId, ct);
            if (user is null)
            {
                return Results.Unauthorized();
            }

            GatewaySessionTicket? ticket = await sessionStore.IssueSessionAsync(user, tokenService.Policy, ct);
            if (ticket is null)
            {
                return Results.Problem("Failed to initialize auth session.", statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            SetNoStore(ctx);
            WriteRefreshCookie(ctx, ticket, tokenService.Policy, environment);
            return Results.Ok(BuildAuthResponse(ticket, tokenService));
        }).AllowAnonymous();

        group.MapPost("/login", async (
            HttpContext ctx,
            PasswordLoginRequest request,
            ISessionStore sessionStore,
            JwtSessionTokenService tokenService,
            IConfiguration configuration,
            IHostEnvironment environment,
            LoginThrottle throttle,
            CancellationToken ct) =>
        {
            string? sharedPassword = configuration["Auth:SharedPassword"];
            if (!string.Equals(authMode, "JwtToken", StringComparison.OrdinalIgnoreCase) ||
                string.IsNullOrEmpty(sharedPassword))
            {
                return Results.NotFound();
            }

            SetNoStore(ctx);
            string? email = NormalizeLoginName(request.Username, configuration["Auth:LoginEmailDomain"] ?? "andortech.com");
            if (email is not null && throttle.IsPaused(email))
            {
                return Results.Json(new { error = "Too many wrong attempts. Try again in a few minutes." }, statusCode: StatusCodes.Status429TooManyRequests);
            }

            bool passwordOk = PasswordMatches(request.Password, sharedPassword);
            ResolvedIdentity? user = email is null ? null : await sessionStore.GetActiveUserByEmailAsync(email, ct);
            if (!passwordOk || user is null)
            {
                if (email is not null)
                {
                    throttle.Failed(email);
                }

                return Results.Json(new { error = "Invalid username or password." }, statusCode: StatusCodes.Status401Unauthorized);
            }

            throttle.Succeeded(email!);
            GatewaySessionTicket? ticket = await sessionStore.IssueSessionAsync(user, tokenService.Policy, ct);
            if (ticket is null)
            {
                return Results.Problem("Failed to initialize auth session.", statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            WriteRefreshCookie(ctx, ticket, tokenService.Policy, environment);
            return Results.Ok(BuildAuthResponse(ticket, tokenService));
        }).AllowAnonymous();

        group.MapPost("/session", async (
            HttpContext ctx,
            ISessionStore sessionStore,
            JwtSessionTokenService tokenService,
            IHostEnvironment environment,
            CancellationToken ct) =>
        {
            ResolvedIdentity? user = ExtractIdentity(ctx.User);
            if (user is null)
            {
                return Results.Unauthorized();
            }

            GatewaySessionTicket? ticket = await sessionStore.IssueSessionAsync(user, tokenService.Policy, ct);
            if (ticket is null)
            {
                return Results.Problem("Failed to initialize auth session.", statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            SetNoStore(ctx);
            WriteRefreshCookie(ctx, ticket, tokenService.Policy, environment);
            return Results.Ok(BuildAuthResponse(ticket, tokenService));
        }).RequireAuthorization("AccessRequestUser");

        group.MapPost("/refresh", async (
            HttpContext ctx,
            ISessionStore sessionStore,
            JwtSessionTokenService tokenService,
            IHostEnvironment environment,
            CancellationToken ct) =>
        {
            SetNoStore(ctx);
            string? rawRefresh = ctx.Request.Cookies[tokenService.Policy.CookieName];
            if (string.IsNullOrWhiteSpace(rawRefresh))
            {
                return Results.Unauthorized();
            }

            GatewaySessionTicket? rotated = await sessionStore.RotateSessionAsync(rawRefresh, tokenService.Policy, ct);
            if (rotated is null)
            {
                DeleteRefreshCookie(ctx, tokenService.Policy, environment);
                return Results.Unauthorized();
            }

            WriteRefreshCookie(ctx, rotated, tokenService.Policy, environment);
            return Results.Ok(BuildAuthResponse(rotated, tokenService));
        }).AllowAnonymous();

        group.MapPost("/logout", async (
            HttpContext ctx,
            ISessionStore sessionStore,
            SessionRevocationCache revocationCache,
            JwtSessionTokenService tokenService,
            IHostEnvironment environment,
            CancellationToken ct) =>
        {
            SetNoStore(ctx);
            Guid? sid = Guid.TryParse(ctx.User.FindFirstValue("sid"), out Guid parsedSid) ? parsedSid : null;
            string? jti = ctx.User.FindFirstValue(JwtRegisteredClaimNames.Jti);
            string? refreshToken = ctx.Request.Cookies[tokenService.Policy.CookieName];

            List<Guid> revokedSids = await sessionStore.RevokeSessionAsync(
                new GatewayRevokeRequest(sid, refreshToken, false, null, null, "UserLogout"),
                ct);

            DateTimeOffset revocationHorizon = DateTimeOffset.UtcNow.AddMinutes(tokenService.Policy.AccessTokenMinutes + 2);
            revocationCache.RevokeAccessToken(jti, revocationHorizon);
            if (sid.HasValue)
            {
                revocationCache.RevokeSession(sid.Value, revocationHorizon);
            }

            foreach (Guid revokedId in revokedSids)
            {
                revocationCache.RevokeSession(revokedId, revocationHorizon);
            }

            DeleteRefreshCookie(ctx, tokenService.Policy, environment);
            string? cloudflareLogoutUrl = string.Equals(authMode, "CloudflareAccess", StringComparison.OrdinalIgnoreCase)
                ? "/cdn-cgi/access/logout"
                : null;
            return Results.Ok(new { loggedOut = true, cloudflareLogoutUrl });
        }).AllowAnonymous();

        group.MapPost("/logout-all", async (
            HttpContext ctx,
            ISessionStore sessionStore,
            SessionRevocationCache revocationCache,
            JwtSessionTokenService tokenService,
            IHostEnvironment environment,
            CancellationToken ct) =>
        {
            SetNoStore(ctx);
            Guid? userId = Guid.TryParse(ctx.User.FindFirstValue(ClaimTypes.NameIdentifier), out Guid parsedUser) ? parsedUser : null;
            string? email = ctx.User.FindFirstValue(ClaimTypes.Email);
            string? jti = ctx.User.FindFirstValue(JwtRegisteredClaimNames.Jti);

            List<Guid> revokedSids = await sessionStore.RevokeSessionAsync(
                new GatewayRevokeRequest(null, null, true, userId, email, "LogoutAll"),
                ct);

            DateTimeOffset revocationHorizon = DateTimeOffset.UtcNow.AddMinutes(tokenService.Policy.AccessTokenMinutes + 2);
            revocationCache.RevokeAccessToken(jti, revocationHorizon);
            foreach (Guid revokedId in revokedSids)
            {
                revocationCache.RevokeSession(revokedId, revocationHorizon);
            }

            DeleteRefreshCookie(ctx, tokenService.Policy, environment);
            return Results.Ok(new { loggedOut = true, revokedSessions = revokedSids.Count });
        }).RequireAuthorization("AccessRequestUser");
    }

    /// <summary>Accepts a bare username (<c>rakesh</c>) or a full e-mail; returns the lower-case e-mail or null.</summary>
    public static string? NormalizeLoginName(string? username, string domain)
    {
        string name = (username ?? string.Empty).Trim().ToLowerInvariant();
        if (name.Length is 0 or > 254)
        {
            return null;
        }

        return name.Contains('@') ? name : $"{name}@{domain.Trim().TrimStart('@').ToLowerInvariant()}";
    }

    /// <summary>Constant-time comparison so response timing does not reveal the password.</summary>
    public static bool PasswordMatches(string? supplied, string expected)
    {
        byte[] a = SHA256.HashData(Encoding.UTF8.GetBytes(supplied ?? string.Empty));
        byte[] b = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }

    private static AuthSessionResponse BuildAuthResponse(GatewaySessionTicket ticket, JwtSessionTokenService tokenService)
    {
        var user = new ResolvedIdentity
        {
            Id = ticket.UserId,
            FullName = ticket.FullName,
            Email = ticket.Email,
            Role = ticket.Role
        };
        (string accessToken, DateTime _, string _) = tokenService.IssueAccessToken(ticket.SessionId, user, ticket.IssuedAtUtc);
        return new AuthSessionResponse(
            accessToken,
            tokenService.Policy.AccessTokenMinutes * 60,
            tokenService.Policy.IdleTimeoutMinutes * 60,
            ticket.AbsoluteExpiresAtUtc,
            new AuthUserSummary(ticket.UserId, ticket.FullName, ticket.Email, ticket.Role));
    }

    private static ResolvedIdentity? ExtractIdentity(ClaimsPrincipal principal)
    {
        if (principal.Identity?.IsAuthenticated != true)
        {
            return null;
        }

        string email = principal.FindFirstValue(ClaimTypes.Email) ?? string.Empty;
        string? rawName = principal.FindFirstValue(ClaimTypes.Name);
        string name = string.IsNullOrWhiteSpace(rawName) ? email : rawName;
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        Guid userId = Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out Guid parsed)
            ? parsed
            : Guid.Empty;
        string role = principal.IsInRole(AppRoles.Admin)
            ? AppRoles.Admin
            : principal.IsInRole(AppRoles.Manager)
                ? AppRoles.Manager
                : principal.IsInRole(AppRoles.Pending)
                    ? AppRoles.Pending
                    : AppRoles.Employee;

        return new ResolvedIdentity
        {
            Id = userId,
            Email = email,
            FullName = name,
            Role = role
        };
    }

    private static void SetNoStore(HttpContext ctx)
    {
        ctx.Response.Headers.CacheControl = "no-store, no-cache";
        ctx.Response.Headers.Pragma = "no-cache";
    }

    private static void WriteRefreshCookie(
        HttpContext ctx,
        GatewaySessionTicket ticket,
        AuthPolicyOptions policy,
        IHostEnvironment environment)
    {
        bool secureCookie = !environment.IsDevelopment() || ctx.Request.IsHttps;
        ctx.Response.Cookies.Append(policy.CookieName, ticket.RefreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = secureCookie,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth",
            Expires = ticket.IdleExpiresAtUtc
        });
    }

    private static void DeleteRefreshCookie(HttpContext ctx, AuthPolicyOptions policy, IHostEnvironment environment)
    {
        bool secureCookie = !environment.IsDevelopment() || ctx.Request.IsHttps;
        ctx.Response.Cookies.Delete(policy.CookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = secureCookie,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth"
        });
    }
}
