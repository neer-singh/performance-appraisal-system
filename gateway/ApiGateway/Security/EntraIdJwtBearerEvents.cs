using System.Net;
using System.Security.Claims;

using Contracts.Security;

using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace ApiGateway.Security;

/// <summary>
/// After Microsoft validates the sign-in, map the permanent Entra object ID (and, the first time, the email)
/// to exactly one active employee. Roles always come from our database, never from the token.
/// </summary>
public sealed class EntraIdJwtBearerEvents(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    EntraIdSettings settings,
    ILogger<EntraIdJwtBearerEvents> logger) : JwtBearerEvents
{
    private const string ObjectIdClaim = "http://schemas.microsoft.com/identity/claims/objectidentifier";
    private const string TenantIdClaim = "http://schemas.microsoft.com/identity/claims/tenantid";

    public override Task MessageReceived(MessageReceivedContext context)
    {
        // SignalR cannot send headers on WebSockets; it passes the token in the query string for the hub only.
        string hubToken = context.Request.Query["access_token"].ToString();
        if (!string.IsNullOrWhiteSpace(hubToken) &&
            context.Request.Path.StartsWithSegments("/api/notifications/hub", StringComparison.OrdinalIgnoreCase))
        {
            context.Token = hubToken;
        }

        return Task.CompletedTask;
    }

    public override async Task TokenValidated(TokenValidatedContext context)
    {
        ClaimsPrincipal? principal = context.Principal;
        string? tenantId = principal?.FindFirstValue("tid") ?? principal?.FindFirstValue(TenantIdClaim);
        if (!string.Equals(tenantId, settings.TenantId, StringComparison.OrdinalIgnoreCase))
        {
            context.Fail("Microsoft sign-in is from a different organisation.");
            return;
        }

        string? objectId = principal?.FindFirstValue("oid") ?? principal?.FindFirstValue(ObjectIdClaim);
        if (!Guid.TryParse(objectId, out _))
        {
            context.Fail("Microsoft sign-in has no object ID.");
            return;
        }

        string email = (principal?.FindFirstValue("preferred_username")
                        ?? principal?.FindFirstValue("email")
                        ?? principal?.FindFirstValue("upn")
                        ?? principal?.FindFirstValue(ClaimTypes.Email)
                        ?? principal?.FindFirstValue(ClaimTypes.Upn)
                        ?? string.Empty).Trim().ToLowerInvariant();
        string displayName = principal?.FindFirstValue("name") ?? string.Empty;
        if (string.IsNullOrWhiteSpace(displayName))
        {
            int at = email.IndexOf('@');
            displayName = at > 0 ? email[..at] : email;
        }

        string gatewaySecret = configuration["InternalGateway:Secret"]
            ?? throw new InvalidOperationException("InternalGateway:Secret missing");
        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        string path = $"/internal/users/by-entra-id?objectId={Uri.EscapeDataString(objectId!)}";
        if (email.Length > 0)
        {
            path += $"&email={Uri.EscapeDataString(email)}";
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add(InternalHeaders.GatewaySecret, gatewaySecret);
        using HttpResponseMessage response = await client.SendAsync(request, context.HttpContext.RequestAborted);

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            if (email.Length == 0)
            {
                context.Fail("Microsoft sign-in is not linked to an employee and has no email for an access request.");
                return;
            }

            logger.LogInformation("Microsoft account {Email} is not yet linked to an active employee; issuing Pending principal.", email);
            List<Claim> pendingClaims = PluggableIdentityHandler.BuildClaims(new ResolvedIdentity
            {
                Id = Guid.Empty,
                FullName = displayName.Trim(),
                Email = email,
                Role = AppRoles.Pending
            });
            context.Principal = new ClaimsPrincipal(new ClaimsIdentity(pendingClaims, context.Scheme.Name));
            return;
        }

        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Entra object-ID lookup failed with status {StatusCode}.", (int)response.StatusCode);
            context.Fail("Microsoft sign-in identity lookup failed.");
            return;
        }

        ResolvedIdentity? user = await response.Content.ReadFromJsonAsync<ResolvedIdentity>(
            cancellationToken: context.HttpContext.RequestAborted);
        if (user is null || user.Id == Guid.Empty || string.IsNullOrWhiteSpace(user.FullName) || string.IsNullOrWhiteSpace(user.Role))
        {
            logger.LogWarning("Entra object-ID lookup returned an invalid identity.");
            context.Fail("Microsoft sign-in is not assigned to an active employee.");
            return;
        }

        context.Principal = new ClaimsPrincipal(new ClaimsIdentity(PluggableIdentityHandler.BuildClaims(user), context.Scheme.Name));
    }
}
