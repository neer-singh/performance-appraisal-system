using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace AppraisalService.Tests;

public class Phase3ServiceTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Employee = Guid.NewGuid();
    private static readonly Guid Manager = Guid.NewGuid();
    private static readonly Guid Admin = Guid.NewGuid();

    private static (AppraisalDbContext Db, Phase3Service Service) Create()
    {
        var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        IConfigurationRoot config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Compensation:MaxIncrementPercent"] = "20"
        }).Build();
        return (db, new Phase3Service(db, new Phase3Org(), config));
    }

    [Fact]
    public async Task CalibrationSessionListingRequiresManagerOrAdmin()
    {
        (AppraisalDbContext _, Phase3Service? service) = Create();
        await service.CreateCalibrationSessionAsync(Cycle, Admin, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreateCalibrationSessionRequest("FY Calibration"), default);

        ServiceResult<List<CalibrationSessionDto>> visible = await service.GetCalibrationSessionsAsync(Cycle, PermissionCatalog.Defaults(AppRoles.Manager), default);
        ServiceResult<List<CalibrationSessionDto>> forbidden = await service.GetCalibrationSessionsAsync(Cycle, PermissionCatalog.Defaults(AppRoles.Employee), default);

        visible.Success.Should().BeTrue();
        visible.Data.Should().ContainSingle().Which.Name.Should().Be("FY Calibration");
        forbidden.StatusCode.Should().Be(403);
    }

    [Fact]
    public async Task CalibrationOverrideWritesImmutableAuditRecord()
    {
        (AppraisalDbContext? db, Phase3Service? service) = Create();
        ServiceResult<Guid> created = await service.CreateCalibrationSessionAsync(Cycle, Admin, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreateCalibrationSessionRequest("FY Calibration"), default);
        Guid sessionId = created.Data;
        ServiceResult<CalibrationAdjustmentDto> changed = await service.AdjustCalibrationAsync(Cycle, sessionId, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin),
            "corr", new CalibrationAdjustmentRequest(3, 2, "Evidence reviewed"), default);
        changed.Success.Should().BeTrue();
        ServiceResult<List<CalibrationAuditDto>> audit = await service.GetCalibrationAuditAsync(Cycle, sessionId, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);
        audit.Data.Should().ContainSingle().Which.Action.Should().Be("CalibrationOverride");
        db.CalibrationAdjustments.Should().ContainSingle();
    }

    [Fact]
    public async Task CompensationEnforcesHierarchyAndIncrementCap()
    {
        (AppraisalDbContext _, Phase3Service? service) = Create();
        ServiceResult<CompensationRecommendationDto> unauthorized = await service.RecommendCompensationAsync(Cycle, Employee, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Manager),
            new CompensationRecommendationRequest(5, false, "Reason"), default);
        unauthorized.StatusCode.Should().Be(403);

        ServiceResult<CompensationRecommendationDto> overCap = await service.RecommendCompensationAsync(Cycle, Employee, Manager, PermissionCatalog.Defaults(AppRoles.Manager),
            new CompensationRecommendationRequest(20.01m, false, "Reason"), default);
        overCap.StatusCode.Should().Be(400);
    }

    [Fact]
    public async Task CycleCompensationListingReturnsScopedRecordsWithoutNotFoundErrors()
    {
        (AppraisalDbContext? db, Phase3Service? service) = Create();
        ServiceResult<List<CompensationRecommendationDto>> emptyResult = await service.GetCycleCompensationAsync(Cycle, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);
        emptyResult.Success.Should().BeTrue();
        emptyResult.Data.Should().BeEmpty();

        var outsiderId = Guid.NewGuid();
        db.CompensationRecommendations.AddRange(
            new CompensationRecommendation
            {
                Id = Guid.NewGuid(),
                CycleId = Cycle,
                EmployeeId = Employee,
                RecommendedById = Manager,
                IncrementPercent = 8.5m,
                Reason = "Strong delivery"
            },
            new CompensationRecommendation
            {
                Id = Guid.NewGuid(),
                CycleId = Cycle,
                EmployeeId = outsiderId,
                RecommendedById = Guid.NewGuid(),
                IncrementPercent = 6.0m,
                Reason = "Other tree"
            });
        await db.SaveChangesAsync();

        ServiceResult<List<CompensationRecommendationDto>> adminAll = await service.GetCycleCompensationAsync(Cycle, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);
        adminAll.Data.Should().HaveCount(2);

        // Unapproved PendingManager recommendations must remain hidden from the employee
        ServiceResult<List<CompensationRecommendationDto>> empBeforeApproval = await service.GetCycleCompensationAsync(Cycle, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default);
        empBeforeApproval.Data.Should().BeEmpty();
        ServiceResult<CompensationRecommendationDto> singleBeforeApproval = await service.GetCompensationAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default);
        singleBeforeApproval.StatusCode.Should().Be(404);

        db.CompensationRecommendations.First(x => x.EmployeeId == Employee).Status = CompensationStatus.Approved;
        await db.SaveChangesAsync();

        ServiceResult<List<CompensationRecommendationDto>> empAfterApproval = await service.GetCycleCompensationAsync(Cycle, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default);
        empAfterApproval.Data.Should().ContainSingle().Which.EmployeeId.Should().Be(Employee);
    }

    private sealed class Phase3Org : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) =>
            Task.FromResult<OrgUserDto?>(new OrgUserDto(userId, "", "", "", "", Guid.Empty, "",
                Manager, "", "", null, null, "Employee"));
        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(cycleId == Cycle ? new OrgCycleDto(Cycle, "Cycle", "FY", "Active", 1, 8) : null);
        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(new OrgDepartmentDto(departmentId, "Engineering", "ENG"));
        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(new CanManageDto(managerId == Manager && employeeId == Employee, "L1"));
        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default) =>
            Task.FromResult(new List<OrgUserDto>());
    }
}
