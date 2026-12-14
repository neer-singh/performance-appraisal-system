using System.Collections.Concurrent;

namespace ApiGateway.Security;

/// <summary>
/// Pauses a username after repeated wrong passwords. Everyone shares one password, so guessing must be slow.
/// </summary>
public sealed class LoginThrottle
{
    private const int MaxFailures = 10;
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(5);
    private readonly ConcurrentDictionary<string, (int Count, DateTime Since)> _failures = new(StringComparer.Ordinal);

    public bool IsPaused(string name) =>
        _failures.TryGetValue(name, out (int Count, DateTime Since) entry)
        && entry.Count >= MaxFailures
        && DateTime.UtcNow - entry.Since < Window;

    public void Failed(string name) =>
        _failures.AddOrUpdate(
            name,
            _ => (1, DateTime.UtcNow),
            (_, entry) => DateTime.UtcNow - entry.Since < Window ? (entry.Count + 1, entry.Since) : (1, DateTime.UtcNow));

    public void Succeeded(string name) => _failures.TryRemove(name, out _);
}
