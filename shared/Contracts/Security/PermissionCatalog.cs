
namespace Contracts.Security;

/// <summary>Every permission key, and the keys each kind of user starts with. Admin always holds all of them.</summary>
public static class PermissionCatalog
{
    private static readonly string[] EmployeeKeys =
    [
        "goals.read", "kpi.read", "kpi.edit", "selfreview.read", "selfreview.edit",
        "feedback.respond", "pip.read"
    ];

    private static readonly string[] ManagerKeys =
    [
        .. EmployeeKeys,
        "goals.review", "reviews.manage", "feedback.request", "calibration.read",
        "compensation.read", "compensation.recommend", "compensation.approve",
        "pip.manage", "analytics.read"
    ];

    // Kept back from managers by default. Admin holds every key, so nothing here names the Admin role.
    private static readonly string[] ElevatedKeys =
    [
        "people.read.all", "users.manage", "cycles.manage", "frameworks.manage", "reviews.private",
        "calibration.manage", "compensation.finalize", "pip.cosign", "analytics.org"
    ];

    public static IReadOnlyList<string> All { get; } = [.. ManagerKeys, .. ElevatedKeys];

    public static IReadOnlyList<string> Defaults(string role) =>
        role switch
        {
            _ when string.Equals(role, AppRoles.Admin, StringComparison.OrdinalIgnoreCase) => All,
            _ when string.Equals(role, AppRoles.Manager, StringComparison.OrdinalIgnoreCase) => ManagerKeys,
            _ when string.Equals(role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase) => EmployeeKeys,
            _ => []
        };

    public static IReadOnlyList<string> Effective(string role, IEnumerable<string> extra)
    {
        HashSet<string> held = [.. Defaults(role), .. extra];
        return All.Where(held.Contains).ToList();
    }
}
