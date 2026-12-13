using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

using Microsoft.IdentityModel.Tokens;

namespace ApiGateway.Security;

public sealed record AuthPolicyOptions(
    int AccessTokenMinutes,
    int IdleTimeoutMinutes,
    int AbsoluteTimeoutHours,
    int ClockSkewSeconds,
    string CookieName)
{
    public static AuthPolicyOptions FromConfiguration(IConfiguration configuration)
    {
        int accessMinutes = Math.Clamp(configuration.GetValue("Auth:AccessTokenMinutes", 15), 5, 60);
        int idleMinutes = Math.Clamp(configuration.GetValue("Auth:IdleTimeoutMinutes", 20), 5, 120);
        int absoluteHours = Math.Clamp(configuration.GetValue("Auth:AbsoluteTimeoutHours", 12), 1, 24);
        int clockSkewSeconds = Math.Clamp(configuration.GetValue("Auth:ClockSkewSeconds", 60), 0, 120);
        return new AuthPolicyOptions(accessMinutes, idleMinutes, absoluteHours, clockSkewSeconds, "pas_refresh_token");
    }
}

/// <summary>
/// Thread-safe in-memory blocklist for immediately revoking logged-out JWT access tokens (by jti)
/// and terminated session families (by sid) until their natural expiration.
/// </summary>
public sealed class SessionRevocationCache
{
    private readonly ConcurrentDictionary<string, DateTimeOffset> _revokedJtis = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<Guid, DateTimeOffset> _revokedSids = new();

    public void RevokeAccessToken(string? jti, DateTimeOffset expiresAtUtc)
    {
        if (string.IsNullOrWhiteSpace(jti))
        {
            return;
        }

        PruneExpired();
        _revokedJtis[jti] = expiresAtUtc;
    }

    public void RevokeSession(Guid sessionId, DateTimeOffset expiresAtUtc)
    {
        if (sessionId == Guid.Empty)
        {
            return;
        }

        PruneExpired();
        _revokedSids[sessionId] = expiresAtUtc;
    }

    public bool IsRevoked(string? jti, Guid? sessionId)
    {
        DateTimeOffset now = DateTimeOffset.UtcNow;
        if (!string.IsNullOrWhiteSpace(jti) &&
            _revokedJtis.TryGetValue(jti, out DateTimeOffset jtiExp) &&
            jtiExp > now)
        {
            return true;
        }

        if (sessionId.HasValue &&
            sessionId.Value != Guid.Empty &&
            _revokedSids.TryGetValue(sessionId.Value, out DateTimeOffset sidExp) &&
            sidExp > now)
        {
            return true;
        }

        return false;
    }

    private void PruneExpired()
    {
        DateTimeOffset now = DateTimeOffset.UtcNow;
        foreach (KeyValuePair<string, DateTimeOffset> entry in _revokedJtis)
        {
            if (entry.Value <= now)
            {
                _revokedJtis.TryRemove(entry.Key, out _);
            }
        }

        foreach (KeyValuePair<Guid, DateTimeOffset> entry in _revokedSids)
        {
            if (entry.Value <= now)
            {
                _revokedSids.TryRemove(entry.Key, out _);
            }
        }
    }
}

/// <summary>
/// Issues and validates short-lived HMAC-SHA256 gateway access JWTs with domain-separated key material.
/// </summary>
public sealed class JwtSessionTokenService
{
    public const string GatewayIssuer = "PeoplePulse.ApiGateway";
    public const string GatewayAudience = "PeoplePulse.Api";
    private const string HkdfInfo = "PeoplePulse.ApiGateway.Jwt.v1";

    private readonly SymmetricSecurityKey _signingKey;
    private readonly JwtSecurityTokenHandler _handler = new();

    public JwtSessionTokenService(IConfiguration configuration, IHostEnvironment environment)
    {
        Policy = AuthPolicyOptions.FromConfiguration(configuration);
        string? explicitKey = configuration["Auth:JwtSigningKey"];
        string? internalSecret = configuration["InternalGateway:Secret"];

        if (!environment.IsDevelopment() && !string.IsNullOrWhiteSpace(explicitKey))
        {
            ValidateStrongSecret(explicitKey, "Auth:JwtSigningKey");
        }

        string sourceMaterial = !string.IsNullOrWhiteSpace(explicitKey)
            ? explicitKey
            : internalSecret ?? throw new InvalidOperationException("InternalGateway:Secret must be configured.");

        byte[] derived = HKDF.DeriveKey(
            HashAlgorithmName.SHA256,
            Encoding.UTF8.GetBytes(sourceMaterial),
            32,
            info: Encoding.UTF8.GetBytes(HkdfInfo));
        _signingKey = new SymmetricSecurityKey(derived) { KeyId = "gw-hs256-v1" };
    }

    public AuthPolicyOptions Policy { get; }

    public static void ValidateStrongSecret(string? value, string settingName)
    {
        if (string.IsNullOrWhiteSpace(value) ||
            value.Length < 32 ||
            string.Equals(value, "dev-gateway-secret-change-in-prod", StringComparison.OrdinalIgnoreCase) ||
            value.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"A non-default {settingName} of at least 32 characters is required outside Development.");
        }
    }

    public (string AccessToken, DateTime ExpiresAtUtc, string Jti) IssueAccessToken(
        Guid sessionId,
        ResolvedIdentity user,
        DateTime authTimeUtc)
    {
        DateTime now = DateTime.UtcNow;
        DateTime expiresAtUtc = now.AddMinutes(Policy.AccessTokenMinutes);
        string jti = Guid.NewGuid().ToString("N");
        long authTimeEpoch = new DateTimeOffset(DateTime.SpecifyKind(authTimeUtc, DateTimeKind.Utc)).ToUnixTimeSeconds();

        List<Claim> claims = PluggableIdentityHandler.BuildClaims(user);
        claims.Add(new Claim(JwtRegisteredClaimNames.Jti, jti));
        claims.Add(new Claim("sid", sessionId.ToString()));
        claims.Add(new Claim("auth_time", authTimeEpoch.ToString(), ClaimValueTypes.Integer64));

        var credentials = new SigningCredentials(_signingKey, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: GatewayIssuer,
            audience: GatewayAudience,
            claims: claims,
            notBefore: now,
            expires: expiresAtUtc,
            signingCredentials: credentials);

        return (_handler.WriteToken(token), expiresAtUtc, jti);
    }

    public TokenValidationParameters CreateValidationParameters() => new()
    {
        ValidateIssuer = true,
        ValidIssuer = GatewayIssuer,
        ValidateAudience = true,
        ValidAudience = GatewayAudience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = _signingKey,
        ValidateLifetime = true,
        RequireExpirationTime = true,
        ClockSkew = TimeSpan.FromSeconds(Policy.ClockSkewSeconds)
    };
}
