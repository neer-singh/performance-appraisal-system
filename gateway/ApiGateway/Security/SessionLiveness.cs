using System.Collections.Concurrent;

namespace ApiGateway.Security;

/// <summary>
/// Ends access for a deactivated user without waiting for the access token to expire. The answer is
/// cached briefly, and an unreachable OrgService leaves the signed token in force.
/// </summary>
public sealed class SessionLiveness(TimeProvider clock)
{
    private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(15);
    private readonly ConcurrentDictionary<Guid, (bool Active, DateTimeOffset Until)> _known = new();

    public async Task<bool> IsActiveAsync(Guid sessionId, ISessionStore store, CancellationToken ct)
    {
        DateTimeOffset now = clock.GetUtcNow();
        if (_known.TryGetValue(sessionId, out (bool Active, DateTimeOffset Until) hit) && hit.Until > now)
        {
            return hit.Active;
        }

        try
        {
            bool active = await store.IsSessionActiveAsync(sessionId, ct);
            _known[sessionId] = (active, now + CacheFor);
            return active;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return true;
        }
    }
}
