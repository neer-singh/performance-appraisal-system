namespace Contracts.Security;

/// <summary>
/// Permission keys as the gateway forwards them. Services check these keys and never a user's role;
/// the role only decides which keys a user starts with (see OrgService PermissionCatalog).
/// </summary>
public static class Perm
{
    public static bool Has(IReadOnlyCollection<string> permissions, string key) =>
        permissions.Contains(key, StringComparer.OrdinalIgnoreCase);

    /// <summary>Anyone who holds at least one key is a signed-in participant; a pending user holds none.</summary>
    public static bool IsParticipant(IReadOnlyCollection<string> permissions) => permissions.Count > 0;

    /// <summary>Wording for audit rows only. It never grants or denies anything.</summary>
    public static string Label(IReadOnlyCollection<string> permissions) =>
        Has(permissions, "users.manage") ? AppRoles.Admin
        : Has(permissions, "goals.review") ? AppRoles.Manager
        : AppRoles.Employee;
}
