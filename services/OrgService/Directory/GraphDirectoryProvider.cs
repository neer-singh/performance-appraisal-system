using System.Net.Http.Headers;
using System.Text.Json;

using Microsoft.Extensions.Options;

namespace OrgService.Directory;

/// <summary>
/// Reads users and their managers from Microsoft Graph with an app-only token (client credentials).
/// Needs the <c>User.Read.All</c> application permission with admin consent.
/// </summary>
public sealed class GraphDirectoryProvider(HttpClient httpClient, IOptions<DirectorySyncOptions> options) : IDirectoryProvider
{
    private const string UserSelect =
        "id,displayName,mail,userPrincipalName,jobTitle,department,employeeId,accountEnabled";

    // Guards against a broken nextLink loop; 200 pages x 999 users is far beyond this company's size.
    private const int MaxPages = 200;

    public async Task<IReadOnlyList<DirectoryUser>> GetUsersAsync(CancellationToken ct)
    {
        DirectorySyncOptions settings = options.Value;
        if (!settings.IsConfigured)
        {
            throw new InvalidOperationException("Directory sync is not configured (tenant, client, secret and allowed domains are required).");
        }

        string token = await GetAccessTokenAsync(settings, ct);
        string graphBase = settings.GraphBaseUrl.TrimEnd('/');
        string? nextUrl = $"{graphBase}/users?$select={UserSelect}&$expand=manager($select=id)&$top=999";
        var users = new List<DirectoryUser>();

        for (int page = 0; nextUrl is not null; page++)
        {
            if (page >= MaxPages)
            {
                throw new InvalidOperationException("Microsoft Graph returned too many pages.");
            }

            if (!nextUrl.StartsWith(graphBase + "/", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Microsoft Graph returned a next page outside the configured Graph address.");
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, nextUrl);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using HttpResponseMessage response = await httpClient.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                throw new HttpRequestException($"Microsoft Graph user query failed with status {(int)response.StatusCode}.");
            }

            using JsonDocument document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            JsonElement root = document.RootElement;
            if (root.TryGetProperty("value", out JsonElement value) && value.ValueKind == JsonValueKind.Array)
            {
                foreach (JsonElement item in value.EnumerateArray())
                {
                    DirectoryUser? user = ReadUser(item);
                    if (user is not null)
                    {
                        users.Add(user);
                    }
                }
            }

            nextUrl = root.TryGetProperty("@odata.nextLink", out JsonElement next) ? next.GetString() : null;
        }

        return users;
    }

    internal static DirectoryUser? ReadUser(JsonElement item)
    {
        string? id = GetString(item, "id");
        if (string.IsNullOrWhiteSpace(id))
        {
            return null;
        }

        string? managerId = item.TryGetProperty("manager", out JsonElement manager) && manager.ValueKind == JsonValueKind.Object
            ? GetString(manager, "id")
            : null;

        return new DirectoryUser(
            ObjectId: id,
            DisplayName: GetString(item, "displayName") ?? string.Empty,
            Mail: GetString(item, "mail"),
            UserPrincipalName: GetString(item, "userPrincipalName"),
            JobTitle: GetString(item, "jobTitle"),
            Department: GetString(item, "department"),
            EmployeeId: GetString(item, "employeeId"),
            AccountEnabled: !item.TryGetProperty("accountEnabled", out JsonElement enabled) || enabled.ValueKind != JsonValueKind.False,
            ManagerObjectId: managerId);
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private async Task<string> GetAccessTokenAsync(DirectorySyncOptions settings, CancellationToken ct)
    {
        string tokenUrl = $"{settings.AuthorityHost.TrimEnd('/')}/{settings.TenantId}/oauth2/v2.0/token";
        using var content = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = settings.ClientId,
            ["client_secret"] = settings.ClientSecret,
            ["scope"] = "https://graph.microsoft.com/.default",
            ["grant_type"] = "client_credentials"
        });
        using HttpResponseMessage response = await httpClient.PostAsync(tokenUrl, content, ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException($"Microsoft Entra token request failed with status {(int)response.StatusCode}.");
        }

        using JsonDocument document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
        return GetString(document.RootElement, "access_token")
            ?? throw new InvalidOperationException("Microsoft Entra token response had no access token.");
    }
}
