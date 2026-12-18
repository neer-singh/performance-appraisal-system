using System.Collections.Concurrent;
using System.Net.Http.Json;

using Contracts.Security;

using Microsoft.AspNetCore.Authorization;

namespace ApiGateway.Security;

/// <summary>
/// The permission keys of a signed-in user, as OrgService holds them. Answers are cached briefly so a change
/// made by an Admin applies within seconds. When OrgService cannot answer, the user holds no keys.
/// </summary>
public sealed class PermissionLookup(IHttpClientFactory httpClientFactory, IConfiguration configuration, TimeProvider clock)
{
    private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(10);
    private readonly ConcurrentDictionary<string, (IReadOnlyList<string> Keys, DateTimeOffset Until)> _known = new();
    private readonly string _secret = configuration["InternalGateway:Secret"]
                                      ?? throw new InvalidOperationException("InternalGateway:Secret missing");

    public async Task<IReadOnlyList<string>> KeysAsync(string userId, CancellationToken ct)
    {
        DateTimeOffset now = clock.GetUtcNow();
        if (_known.TryGetValue(userId, out (IReadOnlyList<string> Keys, DateTimeOffset Until) hit) && hit.Until > now)
        {
            return hit.Keys;
        }

        try
        {
            HttpClient client = httpClientFactory.CreateClient("OrgInternal");
            using var request = new HttpRequestMessage(HttpMethod.Get, "/api/org/me/permissions");
            request.Headers.Add(InternalHeaders.GatewaySecret, _secret);
            request.Headers.Add(InternalHeaders.UserId, userId);
            using HttpResponseMessage response = await client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                return [];
            }

            PermissionPayload? payload = await response.Content.ReadFromJsonAsync<PermissionPayload>(cancellationToken: ct);
            IReadOnlyList<string> keys = payload?.Permissions ?? [];
            _known[userId] = (keys, now + CacheFor);
            return keys;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return [];
        }
    }

    private sealed record PermissionPayload(List<string> Permissions);
}

public sealed class PermissionRequirement(string key) : IAuthorizationRequirement
{
    public string Key { get; } = key;
}

public sealed class PermissionHandler(PermissionLookup lookup) : AuthorizationHandler<PermissionRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, PermissionRequirement requirement)
    {
        string? userId = context.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                         ?? context.User.FindFirst("sub")?.Value;
        if (!string.IsNullOrEmpty(userId) &&
            Perm.Has(await lookup.KeysAsync(userId, CancellationToken.None), requirement.Key))
        {
            context.Succeed(requirement);
        }
    }
}
