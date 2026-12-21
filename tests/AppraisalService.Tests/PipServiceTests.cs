using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Tests;

public class PipServiceTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Employee = Guid.NewGuid();
    private static readonly Guid L1 = Guid.NewGuid();
    private static readonly Guid L2 = Guid.NewGuid();
    private static readonly Guid L3 = Guid.NewGuid();
    private static readonly Guid Admin = Guid.NewGuid();

    private static (AppraisalDbContext Db, PipService Service) Create()
    {
        var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        return (db, new PipService(db, new PipOrg()));
    }

    [Fact]
    public async Task PipsRequireEmployeeAcknowledgementAndHrCosignBeforeActivation()
    {
        (AppraisalDbContext? db, PipService? service) = Create();
        ServiceResult<PipPlanDto> created = await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);
        created.Success.Should().BeTrue();
        created.Data!.Status.Should().Be("PendingApprovals");
        created.Data.Milestones.Select(x => x.DayNumber).Should().Equal(1, 2, 3);
        created.Data.Milestones.Select(x => x.StartDate).Should().NotContainNulls();
        (await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", []), default)).StatusCode.Should().Be(400);
        (await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", [new PipStepInput("Late", new DateOnly(2026, 12, 2), new DateOnly(2026, 12, 1))]), default))
            .StatusCode.Should().Be(400);

        // Until an admin approves, the employee cannot see or acknowledge the plan.
        (await service.GetEmployeePlansAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default))
            .Data.Should().BeEmpty();
        (await service.AcknowledgeAsync(Cycle, created.Data.Id, Employee, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Too early"), default)).StatusCode.Should().Be(409);

        ServiceResult<PipPlanDto> approved = await service.CosignAsync(Cycle, created.Data.Id, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);
        approved.Success.Should().BeTrue();
        approved.Data!.Status.Should().Be("PendingApprovals");
        (await service.GetEmployeePlansAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default))
            .Data.Should().ContainSingle();

        ServiceResult<PipPlanDto> acknowledged = await service.AcknowledgeAsync(Cycle, created.Data.Id, Employee, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("I acknowledge receipt."), default);
        acknowledged.Success.Should().BeTrue();
        acknowledged.Data!.Status.Should().Be("Active");
        acknowledged.Data.ActivatedAtUtc.Should().NotBeNull();
        db.PipAuditEntries.Select(x => x.Action).Should()
            .Contain(["Created", "AdminApproved", "EmployeeAcknowledged", "Activated"]);
    }

    [Fact]
    public async Task ApprovedPlanIsAcknowledgedAutomaticallyAfter48Hours()
    {
        (AppraisalDbContext? db, PipService? service) = Create();
        ServiceResult<PipPlanDto> created = await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);
        await service.CosignAsync(Cycle, created.Data!.Id, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);

        AppraisalService.Domain.PipPlan stored = db.PipPlans.Single();
        stored.CosignedAtUtc = DateTime.UtcNow.AddHours(-49);
        await db.SaveChangesAsync();

        PipPlanDto seen = (await service.GetEmployeePlansAsync(Cycle, Employee, Employee,
            PermissionCatalog.Defaults(AppRoles.Employee), default)).Data!.Single();
        seen.Status.Should().Be("Active");
        seen.EmployeeAcknowledgedAtUtc.Should().NotBeNull();
        db.PipAuditEntries.Select(x => x.Action).Should().Contain("AutoAcknowledged");
    }

    [Fact]
    public async Task BackgroundSweepAcknowledgesOverduePlansWithoutAnyoneOpeningThem()
    {
        (AppraisalDbContext? db, PipService? service) = Create();
        ServiceResult<PipPlanDto> created = await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);
        await service.CosignAsync(Cycle, created.Data!.Id, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default);
        (await service.AutoAcknowledgeAllOverdueAsync(default)).Should().Be(0);

        db.PipPlans.Single().CosignedAtUtc = DateTime.UtcNow.AddHours(-49);
        await db.SaveChangesAsync();

        (await service.AutoAcknowledgeAllOverdueAsync(default)).Should().Be(1);
        db.PipPlans.Single().EmployeeAcknowledgedAtUtc.Should().NotBeNull();
        db.PipPlans.Single().Status.ToString().Should().Be("Active");
    }

    [Fact]
    public async Task OnlyTargetAndAssignedL1OrL2ManagersCanReadConfidentialPlans()
    {
        (AppraisalDbContext _, PipService? service) = Create();
        _ = await service.CreateAsync(Cycle, Employee, L1, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);
        (await service.GetEmployeePlansAsync(Cycle, Employee, Employee, PermissionCatalog.Defaults(AppRoles.Employee), default))
            .Success.Should().BeTrue();
        (await service.GetEmployeePlansAsync(Cycle, Employee, L2, PermissionCatalog.Defaults(AppRoles.Manager), default))
            .Success.Should().BeTrue();
        ServiceResult<List<PipPlanDto>> unrelated = await service.GetEmployeePlansAsync(Cycle, Employee, L3, PermissionCatalog.Defaults(AppRoles.Manager), default);
        unrelated.StatusCode.Should().Be(403);
        ServiceResult<List<PipPlanDto>> peer = await service.GetEmployeePlansAsync(Cycle, Employee, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Employee), default);
        peer.StatusCode.Should().Be(403);

        (await service.GetEmployeePlansAsync(Cycle, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin), default))
            .Success.Should().BeTrue();
    }

    [Fact]
    public async Task AdminCreatedPipRecordsHrCosignAndActivatesUponEmployeeAcknowledgement()
    {
        (AppraisalDbContext? db, PipService? service) = Create();
        ServiceResult<PipPlanDto> created = await service.CreateAsync(Cycle, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);

        created.Success.Should().BeTrue();
        created.Data!.Status.Should().Be("PendingApprovals");
        created.Data.CosignedById.Should().Be(Admin);
        created.Data.CosignedAtUtc.Should().NotBeNull();

        ServiceResult<PipPlanDto> acknowledged = await service.AcknowledgeAsync(Cycle, created.Data.Id, Employee, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Acknowledged by employee."), default);
        acknowledged.Success.Should().BeTrue();
        acknowledged.Data!.Status.Should().Be("Active");
        acknowledged.Data.ActivatedAtUtc.Should().NotBeNull();
        db.PipAuditEntries.Select(x => x.Action).Should()
            .Contain(["Created", "AdminApproved", "EmployeeAcknowledged", "Activated"]);
    }

    [Fact]
    public async Task UpdateMilestone_RejectsNumericEnumValues()
    {
        (AppraisalDbContext _, PipService? service) = Create();
        ServiceResult<PipPlanDto> created = await service.CreateAsync(Cycle, Employee, Admin, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreatePipRequest("Goal", "Criteria", PipSteps.Of("Day 30", "Day 60", "Day 90")), default);
        Guid milestoneId = created.Data!.Milestones[0].Id;
        ServiceResult<PipPlanDto> acknowledged = await service.AcknowledgeAsync(Cycle, created.Data.Id, Employee,
            PermissionCatalog.Defaults(AppRoles.Employee), new PipAcknowledgementRequest("Acknowledged."), default);

        ServiceResult<PipMilestoneDto> result = await service.UpdateMilestoneAsync(Cycle, created.Data.Id, milestoneId,
            Admin, PermissionCatalog.Defaults(AppRoles.Admin), new UpdatePipMilestoneRequest("1"), default);

        acknowledged.Success.Should().BeTrue();
        result.StatusCode.Should().Be(400);
    }

    private sealed class PipOrg : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) =>
            Task.FromResult<OrgUserDto?>(new OrgUserDto(userId, "", "", "", "", Guid.Empty, "",
                L1, "", "", L2, "", "Employee"));

        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(cycleId == Cycle
                ? new OrgCycleDto(Cycle, "Cycle", "FY", "Active", 1, 8)
                : null);

        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(new OrgDepartmentDto(departmentId, "Engineering", "ENG"));

        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default)
        {
            string relationship = managerId == L1 ? "L1" : managerId == L2 ? "L2" : managerId == L3 ? "L3" : "None";
            return Task.FromResult(new CanManageDto(relationship != "None", relationship));
        }

        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default) =>
            Task.FromResult(new List<OrgUserDto>());
    }
}
