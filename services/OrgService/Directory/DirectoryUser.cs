namespace OrgService.Directory;

/// <summary>One person as read from the company directory (Microsoft Entra ID via Graph).</summary>
public sealed record DirectoryUser(
    string ObjectId,
    string DisplayName,
    string? Mail,
    string? UserPrincipalName,
    string? JobTitle,
    string? Department,
    string? EmployeeId,
    bool AccountEnabled,
    string? ManagerObjectId);

/// <summary>Reads every user from the company directory. Swappable so tests and future providers need no Graph.</summary>
public interface IDirectoryProvider
{
    Task<IReadOnlyList<DirectoryUser>> GetUsersAsync(CancellationToken ct);
}
