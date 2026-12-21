using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;

using Xunit;

namespace AppraisalService.Tests;

public class ProgressServiceTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Asha = Guid.NewGuid();
    private static readonly Guid Ravi = Guid.NewGuid();
    private static readonly Guid Boss = Guid.NewGuid();

    private sealed class TreeOrg : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) => Task.FromResult<OrgUserDto?>(null);

        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) => Task.FromResult<OrgCycleDto?>(null);

        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) => Task.FromResult<OrgDepartmentDto?>(null);

        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(new CanManageDto(true, "L1"));

        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default) =>
            Task.FromResult(new List<OrgUserDto>
            {
                new(Ravi, "E-2", "Ravi", "r@x.com", "Dev", Guid.NewGuid(), "Honeywell-ODC", Boss, "Boss", null, null, null, "Employee"),
                new(Asha, "E-1", "Asha", "a@x.com", "Dev", Guid.NewGuid(), "Honeywell-ODC", Boss, "Boss", null, Guid.NewGuid(), "Skip", "Employee"),
            });
    }

    [Fact]
    public async Task ShowsEveryStepPerPerson_AndOnlyToManagersAndAdmins()
    {
        using var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        db.GoalPlans.Add(new GoalPlan { Id = Guid.NewGuid(), CycleId = Cycle, EmployeeId = Asha, Status = GoalPlanStatus.Approved });
        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = Cycle,
            EmployeeId = Asha,
            GoalPlanId = Guid.NewGuid(),
            Status = AppraisalReviewStatus.Calibrated,
            SelfSubmittedAtUtc = DateTime.UtcNow,
            L1SubmittedAtUtc = DateTime.UtcNow,
            CalibratedAtUtc = DateTime.UtcNow,
            EmployeeSignedAtUtc = DateTime.UtcNow
        });
        db.IdpPlans.Add(new IdpPlan { Id = Guid.NewGuid(), CycleId = Cycle, EmployeeId = Asha, EmployeeSignedAtUtc = DateTime.UtcNow });
        await db.SaveChangesAsync();
        var service = new ProgressService(db, new TreeOrg());

        (await service.GetAsync(Cycle, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);

        ServiceResult<List<CycleProgressRowDto>> result = await service.GetAsync(Cycle, Boss, PermissionCatalog.Defaults(AppRoles.Manager), default);
        result.Success.Should().BeTrue();
        result.Data.Should().HaveCount(2);

        CycleProgressRowDto asha = result.Data!.Single(r => r.FullName == "Asha");
        asha.Goals.Should().Be("Approved");
        asha.SelfReview.Should().Be("Done");
        asha.ManagerReviewed.Should().BeTrue();
        asha.NeedsSeniorReview.Should().BeTrue();
        asha.SeniorReviewed.Should().BeFalse();
        asha.Calibrated.Should().BeTrue();
        asha.EmployeeSigned.Should().BeTrue();
        asha.ManagerSigned.Should().BeFalse();
        asha.Idp.Should().Be("Signed");

        CycleProgressRowDto ravi = result.Data!.Single(r => r.FullName == "Ravi");
        ravi.Goals.Should().Be("NotStarted");
        ravi.SelfReview.Should().Be("NotStarted");
        ravi.NeedsSeniorReview.Should().BeFalse();
        ravi.Idp.Should().Be("NotStarted");
        ravi.Project.Should().Be("Honeywell-ODC");
    }
}
