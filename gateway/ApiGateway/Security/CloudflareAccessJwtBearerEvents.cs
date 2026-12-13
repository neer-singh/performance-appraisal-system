using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;

using Contracts.Security;

using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace ApiGateway.Security;

public sealed class CloudflareAccessJwtBearerEvents(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<CloudflareAccessJwtBearerEvents> logger,
    SessionRevocationCache? revocationCache = null) : JwtBearerEvents
{
    public override Task MessageReceived(MessageReceivedContext context)
    {
        string token = context.Request.Headers["Cf-Access-Jwt-Assertion"].ToString();
        if (string.IsNullOrWhiteSpace(token))
        {
            token = context.Request.Cookies["CF_Authorization"] ?? string.Empty;
        }

        if (string.IsNullOrWhiteSpace(token))
        {
            context.NoResult();
            return Task.CompletedTask;
        }

        context.Token = token;
        return Task.CompletedTask;
    }

    public override async Task TokenValidated(TokenValidatedContext context)
    {
        ClaimsPrincipal? cloudflarePrincipal = context.Principal;
        string? jti = cloudflarePrincipal?.FindFirstValue(JwtRegisteredClaimNames.Jti);
        if (revocationCache?.IsRevoked(jti, null) == true)
        {
            context.Fail("Cloudflare Access token has been revoked.");
            return;
        }

        AuthPolicyOptions authPolicy = AuthPolicyOptions.FromConfiguration(configuration);
        string? rawIssuedAt = cloudflarePrincipal?.FindFirstValue("auth_time")
                           ?? cloudflarePrincipal?.FindFirstValue(JwtRegisteredClaimNames.Iat);
        if (long.TryParse(rawIssuedAt, out long iatEpoch))
        {
            DateTimeOffset issuedAt = DateTimeOffset.FromUnixTimeSeconds(iatEpoch);
            if (issuedAt.AddHours(authPolicy.AbsoluteTimeoutHours) <= DateTimeOffset.UtcNow)
            {
                context.Fail("Cloudflare Access session exceeded maximum lifetime.");
                return;
            }
        }

        string? email = cloudflarePrincipal?.FindFirst("email")?.Value
                     ?? cloudflarePrincipal?.FindFirstValue(ClaimTypes.Email);
        if (string.IsNullOrWhiteSpace(email))
        {
            context.Fail("Cloudflare Access identity has no email claim.");
            return;
        }

        string normalizedEmail = email.Trim().ToLowerInvariant();
        string displayName = cloudflarePrincipal?.FindFirst("name")?.Value
                          ?? cloudflarePrincipal?.FindFirstValue(ClaimTypes.Name)
                          ?? string.Empty;
        if (string.IsNullOrWhiteSpace(displayName))
        {
            int atIndex = normalizedEmail.IndexOf('@');
            displayName = atIndex > 0 ? normalizedEmail[..atIndex] : normalizedEmail;
        }

        string? gatewaySecret = configuration["InternalGateway:Secret"];
        if (string.IsNullOrWhiteSpace(gatewaySecret))
        {
            throw new InvalidOperationException("InternalGateway:Secret missing");
        }

        HttpClient client = httpClientFactory.CreateClient("OrgInternal");
        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"/internal/users/by-email?email={Uri.EscapeDataString(normalizedEmail)}");
        request.Headers.Add(InternalHeaders.GatewaySecret, gatewaySecret);

        using HttpResponseMessage response = await client.SendAsync(
            request,
            context.HttpContext.RequestAborted);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            logger.LogInformation(
                "Cloudflare Access email {Email} is not yet linked to an active employee; issuing Pending principal.",
                normalizedEmail);
            List<Claim> pendingClaims = PluggableIdentityHandler.BuildClaims(new ResolvedIdentity
            {
                Id = Guid.Empty,
                FullName = displayName.Trim(),
                Email = normalizedEmail,
                Role = AppRoles.Pending
            });
            context.Principal = new ClaimsPrincipal(new ClaimsIdentity(pendingClaims, context.Scheme.Name));
            return;
        }

        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning(
                "Cloudflare Access email-to-user lookup failed with status {StatusCode}.",
                (int)response.StatusCode);
            context.Fail("Cloudflare Access identity lookup failed.");
            return;
        }

        ResolvedIdentity? user = await response.Content.ReadFromJsonAsync<ResolvedIdentity>(
            cancellationToken: context.HttpContext.RequestAborted);
        if (user is null ||
            user.Id == Guid.Empty ||
            string.IsNullOrWhiteSpace(user.FullName) ||
            string.IsNullOrWhiteSpace(user.Role) ||
            !string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            logger.LogWarning("Cloudflare Access email-to-user lookup returned an invalid identity.");
            context.Fail("Cloudflare Access identity is not assigned to an active employee.");
            return;
        }

        List<Claim> claims = PluggableIdentityHandler.BuildClaims(user);
        context.Principal = new ClaimsPrincipal(new ClaimsIdentity(claims, context.Scheme.Name));
    }
}
