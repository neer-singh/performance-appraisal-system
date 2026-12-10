using System.Security.Claims;
using Contracts.Security;

namespace ApiGateway.Security;

public sealed class CompanyDomainPolicy
{
    public string[] AllowedEmailDomains { get; set; } = ["andotech.com", "andortech.com"];
    public bool EnforceInDev { get; set; } = true;
}

public sealed class CompanyDomainMiddleware(
    RequestDelegate next,
    IConfiguration configuration,
    ILogger<CompanyDomainMiddleware> logger)
{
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
                    ?? context.User.FindFirstValue("preferred_username");

        var hostedDomain = context.User.FindFirstValue("hd");

        if (!IsAllowedCompanyUser(email, hostedDomain, _policy.AllowedEmailDomains))
        {
            logger.LogWarning(
                "Blocked non-company user login attempt. Email={Email}, HostedDomain={HostedDomain}",
                email ?? "(missing)", hostedDomain ?? "(none)");

            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new
            {
                error = "Access restricted to authorized Andotech company accounts only.",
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
        IReadOnlyCollection<string> allowedDomains)
    {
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
