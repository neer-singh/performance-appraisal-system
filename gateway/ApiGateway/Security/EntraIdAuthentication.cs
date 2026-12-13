using System.IdentityModel.Tokens.Jwt;

namespace ApiGateway.Security;

/// <summary>
/// Settings for signing in with Microsoft Entra ID (<c>AuthMode=EntraId</c>), section <c>EntraId</c>.
/// Single tenant only: tokens from any other tenant are rejected.
/// </summary>
public sealed class EntraIdSettings
{
    public const string Mode = "EntraId";
    public const string Scheme = "EntraId";

    public required string Instance { get; init; }
    public required string TenantId { get; init; }
    public required string ClientId { get; init; }
    public required IReadOnlyList<string> Audiences { get; init; }

    /// <summary>OpenID metadata (signing keys) for the tenant.</summary>
    public string Authority => $"{Instance}/{TenantId}/v2.0";

    /// <summary>Microsoft issues v2 tokens from <c>login.microsoftonline.com</c> and v1 tokens from <c>sts.windows.net</c>.</summary>
    public IReadOnlyList<string> Issuers => [$"{Instance}/{TenantId}/v2.0", $"https://sts.windows.net/{TenantId}/"];

    public static EntraIdSettings FromConfiguration(IConfiguration configuration)
    {
        string instance = (configuration["EntraId:Instance"] ?? "https://login.microsoftonline.com").Trim().TrimEnd('/');
        if (!Uri.TryCreate(instance, UriKind.Absolute, out Uri? instanceUri) ||
            instanceUri.Scheme != Uri.UriSchemeHttps ||
            instanceUri.AbsolutePath != "/" ||
            !string.IsNullOrEmpty(instanceUri.Query))
        {
            throw new InvalidOperationException("EntraId:Instance must be an HTTPS Microsoft sign-in address.");
        }

        string tenantId = configuration["EntraId:TenantId"]?.Trim() ?? string.Empty;
        if (!Guid.TryParse(tenantId, out _))
        {
            throw new InvalidOperationException("EntraId:TenantId must be the directory (tenant) ID GUID.");
        }

        string clientId = configuration["EntraId:ClientId"]?.Trim() ?? string.Empty;
        if (!Guid.TryParse(clientId, out _))
        {
            throw new InvalidOperationException("EntraId:ClientId must be the application (client) ID GUID.");
        }

        string audience = configuration["EntraId:Audience"]?.Trim() is { Length: > 0 } configured
            ? configured
            : $"api://{clientId}";

        return new EntraIdSettings
        {
            Instance = instance,
            TenantId = tenantId.ToLowerInvariant(),
            ClientId = clientId.ToLowerInvariant(),
            Audiences = [audience, clientId.ToLowerInvariant()]
        };
    }

    /// <summary>
    /// Routing only (no trust): true when the bearer token claims to come from this tenant.
    /// The Entra scheme then fully validates signature, issuer, audience and lifetime.
    /// </summary>
    public bool LooksLikeEntraToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        var handler = new JwtSecurityTokenHandler();
        if (!handler.CanReadToken(token))
        {
            return false;
        }

        string issuer = handler.ReadJwtToken(token).Issuer;
        return Issuers.Any(valid => string.Equals(valid, issuer, StringComparison.OrdinalIgnoreCase));
    }
}
