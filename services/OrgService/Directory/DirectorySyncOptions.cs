namespace OrgService.Directory;

/// <summary>
/// Settings for Microsoft Entra directory sync (section <c>DirectorySync</c>).
/// Everything is off until IT supplies the tenant, the app registration and admin consent.
/// </summary>
public sealed class DirectorySyncOptions
{
    public const string SectionName = "DirectorySync";

    public bool Enabled { get; set; }

    public string TenantId { get; set; } = string.Empty;

    public string ClientId { get; set; } = string.Empty;

    public string ClientSecret { get; set; } = string.Empty;

    public string AuthorityHost { get; set; } = "https://login.microsoftonline.com";

    public string GraphBaseUrl { get; set; } = "https://graph.microsoft.com/v1.0";

    /// <summary>Only accounts whose email ends with one of these domains are synced (for example <c>andortech.com</c>).</summary>
    public List<string> AllowedEmailDomains { get; set; } = [];

    /// <summary>Department used when Entra has none for a user.</summary>
    public string DefaultDepartmentName { get; set; } = "Unassigned";

    /// <summary>Runs an <c>Apply</c> sync on a timer when true. Off by default: the first runs should be reviewed by an Admin.</summary>
    public bool ScheduleEnabled { get; set; }

    public int ScheduleIntervalHours { get; set; } = 24;

    public bool IsConfigured =>
        Guid.TryParse(TenantId, out _) &&
        Guid.TryParse(ClientId, out _) &&
        !string.IsNullOrWhiteSpace(ClientSecret) &&
        AllowedEmailDomains.Count > 0;
}
