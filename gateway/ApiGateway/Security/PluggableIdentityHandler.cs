using System.Security.Claims;
using System.Text.Encodings.Web;

using Contracts.Security;

using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Primitives;

namespace ApiGateway.Security;

public sealed class ResolvedIdentity
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = AppRoles.Employee;
}

/// <summary>Development-only header identity handler for the QA persona switcher.</summary>
public interface IUserIdentityResolver
{
    Task<ResolvedIdentity?> ResolveAsync(HttpRequest request, CancellationToken ct = default);
}

public sealed class HeaderUserIdentityResolver(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration) : IUserIdentityResolver
{
    public async Task<ResolvedIdentity?> ResolveAsync(HttpRequest request, CancellationToken ct = default)
    {
        string? rawUserId = request.Headers.TryGetValue(InternalHeaders.DevUserId, out StringValues headerVal)
            ? headerVal.ToString()
            : null;
        if (string.IsNullOrWhiteSpace(rawUserId) &&
            string.Equals(configuration["AuthMode"], "HardcodedSwitcher", StringComparison.OrdinalIgnoreCase) &&
            request.Path.StartsWithSegments("/api/notifications", StringComparison.OrdinalIgnoreCase))
        {
            rawUserId = request.Query["devUserId"].ToString();
        }

        if (!Guid.TryParse(rawUserId, out Guid userId))
        {
            return null;
        }

        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using var req = new HttpRequestMessage(HttpMethod.Get, $"/internal/users/{userId}");
        req.Headers.Add(InternalHeaders.GatewaySecret,
            configuration["InternalGateway:Secret"] ?? throw new InvalidOperationException("InternalGateway:Secret missing"));

        using HttpResponseMessage resp = await client.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<ResolvedIdentity>(cancellationToken: ct);
    }
}

public sealed class PluggableIdentityHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IUserIdentityResolver resolver)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        ResolvedIdentity? identityData = await resolver.ResolveAsync(Request, Context.RequestAborted);
        if (identityData is null)
        {
            return AuthenticateResult.NoResult();
        }

        List<Claim> claims = BuildClaims(identityData);
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme.Name));
        return AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name));
    }

    public static List<Claim> BuildClaims(ResolvedIdentity user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Role, user.Role)
        };

        if (user.Id != Guid.Empty)
        {
            claims.Add(new(ClaimTypes.NameIdentifier, user.Id.ToString()));
            claims.Add(new("sub", user.Id.ToString()));
        }

        // Managers and Admins also hold Employee capability for their own goals.
        if (string.Equals(user.Role, AppRoles.Manager, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(user.Role, AppRoles.Admin, StringComparison.OrdinalIgnoreCase))
        {
            claims.Add(new(ClaimTypes.Role, AppRoles.Employee));
        }

        return claims;
    }
}
