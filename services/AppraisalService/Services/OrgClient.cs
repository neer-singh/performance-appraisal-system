using Contracts.Security;

namespace AppraisalService.Services;

public record OrgUserDto(
    Guid Id,
    string EmployeeCode,
    string FullName,
    string Email,
    string Designation,
    Guid DepartmentId,
    string DepartmentName,
    Guid? L1ManagerId,
    string? L1ManagerName,
    string? L1ManagerEmail,
    Guid? L2ManagerId,
    string? L2ManagerName,
    string Role);

public record OrgCycleDto(
    Guid Id,
    string Name,
    string FiscalYear,
    string Status,
    int MinKras,
    int MaxKras);

public record CanManageDto(bool CanManage, string Relationship);

public interface IOrgClient
{
    Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default);
    Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default);
    Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default);
    Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default);
}

public sealed class OrgClient(HttpClient httpClient, IConfiguration configuration) : IOrgClient
{
    private readonly string _secret = configuration["InternalGateway:Secret"]
                                      ?? throw new InvalidOperationException("InternalGateway:Secret missing");

    private HttpRequestMessage CreateRequest(HttpMethod method, string path)
    {
        var req = new HttpRequestMessage(method, path);
        req.Headers.Add(InternalHeaders.GatewaySecret, _secret);
        return req;
    }

    public async Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default)
    {
        using var req = CreateRequest(HttpMethod.Get, $"/internal/users/{userId}");
        using var resp = await httpClient.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode) return null;
        return await resp.Content.ReadFromJsonAsync<OrgUserDto>(cancellationToken: ct);
    }

    public async Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default)
    {
        using var req = CreateRequest(HttpMethod.Get, $"/internal/cycles/{cycleId}");
        using var resp = await httpClient.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode) return null;
        return await resp.Content.ReadFromJsonAsync<OrgCycleDto>(cancellationToken: ct);
    }

    public async Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default)
    {
        using var req = CreateRequest(HttpMethod.Get, $"/internal/reporting/can-manage/{managerId}/{employeeId}?cycleId={cycleId}");
        using var resp = await httpClient.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode) return new CanManageDto(false, "None");
        return await resp.Content.ReadFromJsonAsync<CanManageDto>(cancellationToken: ct)
               ?? new CanManageDto(false, "None");
    }

    public async Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default)
    {
        using var req = CreateRequest(HttpMethod.Get,
            $"/internal/reporting/tree/{actorId}?cycleId={cycleId}&includeAllForAdmin={includeAllForAdmin.ToString().ToLowerInvariant()}");
        using var resp = await httpClient.SendAsync(req, ct);
        if (!resp.IsSuccessStatusCode) return [];
        return await resp.Content.ReadFromJsonAsync<List<OrgUserDto>>(cancellationToken: ct) ?? [];
    }
}
