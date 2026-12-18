using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Tests;

public class FeedbackServiceTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Employee = Guid.NewGuid();
    private static readonly Guid L1 = Guid.NewGuid();
    private static readonly Guid L2 = Guid.NewGuid();
    private static readonly Guid Outsider = Guid.NewGuid();
    private static readonly Guid Provider = Guid.NewGuid();
    private static readonly Guid Admin = Guid.NewGuid();

    private static (AppraisalDbContext Db, FeedbackService Service) Create()
    {
        var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        return (db, new FeedbackService(db, new Org(), new RecordingPublishEndpoint()));
    }

    private sealed class Org : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) =>
            Task.FromResult<OrgUserDto?>(new OrgUserDto(userId, "E", "Person", "p@example.com", "Role", Guid.NewGuid(),
                "Dept", null, null, null, null, null, AppRoles.Employee));
        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(new OrgCycleDto(cycleId, "Cycle", "FY", "Active", 1, 8));
        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(null);
        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(managerId == L1 ? new CanManageDto(true, "L1")
                : managerId == L2 ? new CanManageDto(true, "L2") : new CanManageDto(false, "None"));
        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin,
            CancellationToken ct = default) => Task.FromResult(new List<OrgUserDto>());
    }

    [Fact]
    public async Task ManagerChainAndAdminRequestAndReadButTheEmployeeNeverDoes()
    {
        (AppraisalDbContext db, FeedbackService service) = Create();
        var request = new CreateFeedbackRequest([Provider], "Project work");

        (await service.RequestAsync(Cycle, Employee, Outsider, PermissionCatalog.Defaults(AppRoles.Manager), request, default)).StatusCode.Should().Be(403);
        (await service.RequestAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Admin), request, default)).StatusCode.Should().Be(403);
        (await service.RequestAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager), request, default)).Success.Should().BeTrue();
        (await service.RequestAsync(Cycle, Employee, L2, PermissionCatalog.Defaults(AppRoles.Manager), request, default)).StatusCode.Should().Be(409);

        Guid id = (await db.FeedbackRequests.SingleAsync()).Id;
        var response = new SubmitFeedbackRequest(4, "Reliable");
        (await service.SubmitAsync(Cycle, id, Outsider, PermissionCatalog.Defaults(AppRoles.Employee), response, default)).StatusCode.Should().Be(404);
        (await service.SubmitAsync(Cycle, id, Provider, PermissionCatalog.Defaults(AppRoles.Employee), response, default)).Success.Should().BeTrue();
        (await service.SubmitAsync(Cycle, id, Provider, PermissionCatalog.Defaults(AppRoles.Employee), response, default)).StatusCode.Should().Be(409);

        (await service.ResultsAsync(Cycle, Employee, L2, PermissionCatalog.Defaults(AppRoles.Manager), default)).Data!.Single().Score.Should().Be(4);
        (await service.ResultsAsync(Cycle, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default)).Success.Should().BeTrue();
        (await service.ResultsAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        (await service.ResultsAsync(Cycle, Employee, Provider, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
    }
}
