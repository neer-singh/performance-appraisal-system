using System.Security.Claims;

namespace ApiGateway.Security;

public sealed class CompanyDomainPolicy
{
    public string[] AllowedEmailDomains { get; set; } = ["andortech.com", "andotech.com"];
    public string[] AllowedTenantIds { get; set; } = [];
    public bool EnforceInDev { get; set; } = true;
}

public sealed class CompanyDomainMiddleware(
    RequestDelegate next,
    IConfiguration configuration,
    ILogger<CompanyDomainMiddleware> logger)
{
    private readonly string[] _allowedTenantIds =
        (configuration.GetSection("SsoPolicy").Get<CompanyDomainPolicy>()?.AllowedTenantIds ?? [])
        .Where(t => !string.IsNullOrWhiteSpace(t))
        .ToArray();

    private readonly CompanyDomainPolicy _policy =
        configuration.GetSection("SsoPolicy").Get<CompanyDomainPolicy>() ?? new CompanyDomainPolicy();

    public async Task InvokeAsync(HttpContext context)
    {
        if (context.User.Identity?.IsAuthenticated != true)
        {
            await next(context);
            return;
        }

        var email = context.User.FindFirstValue(ClaimTypes.Email)
                    ?? context.User.FindFirstValue("email")
                    ?? context.User.FindFirstValue("preferred_username")
                    ?? context.User.FindFirstValue("upn");

        var hostedDomain = context.User.FindFirstValue("hd");
        var tenantId = context.User.FindFirstValue("tid");

        if (!IsAllowedCompanyUser(email, hostedDomain, _policy.AllowedEmailDomains, tenantId, _allowedTenantIds))
        {
            logger.LogWarning(
                "Blocked non-company user login attempt. Email={Email}, HostedDomain={HostedDomain}, TenantId={TenantId}",
                email ?? "(missing)", hostedDomain ?? "(none)", tenantId ?? "(none)");

            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new
            {
                error = "Access restricted to authorized AndorTech Microsoft 365 / company accounts only.",
                code = "SSO_DOMAIN_RESTRICTED",
                allowedDomains = _policy.AllowedEmailDomains
            });
            return;
        }

        await next(context);
    }

    public static bool IsAllowedCompanyUser(
        string? email,
        string? hostedDomain,
        IReadOnlyCollection<string> allowedDomains,
        string? tenantId = null,
        IReadOnlyCollection<string>? allowedTenantIds = null)
    {
        if (allowedTenantIds is { Count: > 0 } && !string.IsNullOrWhiteSpace(tenantId))
        {
            var tenantAllowed = allowedTenantIds.Any(t =>
                string.Equals(t.Trim(), tenantId.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!tenantAllowed)
                return false;
        }
        else if (allowedTenantIds is { Count: > 0 } && string.IsNullOrWhiteSpace(tenantId))
        {
            // When Entra Tenant ID allowlist is configured for JWT tokens without DevAuth, require matching tid if non-empty
            if (!string.IsNullOrWhiteSpace(email) && tenantId is not null)
                return false;
        }

        if (allowedDomains.Count == 0)
            return true;

        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            return false;

        var emailDomain = email.Split('@', 2)[1].Trim();
        var emailAllowed = allowedDomains.Any(d =>
            string.Equals(d.Trim(), emailDomain, StringComparison.OrdinalIgnoreCase));

        if (!emailAllowed)
            return false;

        if (!string.IsNullOrWhiteSpace(hostedDomain))
        {
            var hdAllowed = allowedDomains.Any(d =>
                string.Equals(d.Trim(), hostedDomain.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!hdAllowed)
                return false;
        }

        return true;
    }
}
