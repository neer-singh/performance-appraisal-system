using System.Security.Claims;
using System.Text.Encodings.Web;
using Contracts.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace ApiGateway.Security;

public sealed class DevUserProfile
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
}

public sealed class DevAuthOptions : AuthenticationSchemeOptions
{
    public bool Enabled { get; set; }
}

public sealed class DevAuthHandler(
    IOptionsMonitor<DevAuthOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration)
    : AuthenticationHandler<DevAuthOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Options.Enabled)
        {
            return AuthenticateResult.NoResult();
        }

        if (!Request.Headers.TryGetValue(InternalHeaders.DevUserId, out var rawUserId) ||
            !Guid.TryParse(rawUserId.ToString(), out var userId))
        {
            return AuthenticateResult.NoResult();
        }

        try
        {
            var client = httpClientFactory.CreateClient("OrgInternal");
            using var req = new HttpRequestMessage(HttpMethod.Get, $"/internal/users/{userId}");
            req.Headers.Add(InternalHeaders.GatewaySecret,
                configuration["InternalGateway:Secret"] ?? throw new InvalidOperationException("InternalGateway:Secret missing"));

            using var resp = await client.SendAsync(req, Context.RequestAborted);
            if (!resp.IsSuccessStatusCode)
            {
                return AuthenticateResult.Fail("Unknown dev user id.");
            }

            var profile = await resp.Content.ReadFromJsonAsync<DevUserProfile>(cancellationToken: Context.RequestAborted);
            if (profile is null)
            {
                return AuthenticateResult.Fail("Invalid user profile response.");
            }

            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, profile.Id.ToString()),
                new("sub", profile.Id.ToString()),
                new(ClaimTypes.Name, profile.FullName),
                new(ClaimTypes.Email, profile.Email),
                new(ClaimTypes.Role, profile.Role)
            };

            // Managers also hold Employee capability for self-goals
            if (profile.Role != AppRoles.Employee)
            {
                claims.Add(new(ClaimTypes.Role, AppRoles.Employee));
            }

            var identity = new ClaimsIdentity(claims, Scheme.Name);
            var principal = new ClaimsPrincipal(identity);
            return AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name));
        }
        catch (Exception ex)
        {
            Logger.LogError(ex, "Failed resolving dev user {UserId} from OrgService", userId);
            return AuthenticateResult.Fail("Failed resolving dev persona.");
        }
    }
}
