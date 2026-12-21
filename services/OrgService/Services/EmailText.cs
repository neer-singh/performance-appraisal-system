namespace OrgService.Services;

public static class EmailText
{
    public static string NormalizeEmail(string? email) => email?.Trim().ToLowerInvariant() ?? string.Empty;
}
