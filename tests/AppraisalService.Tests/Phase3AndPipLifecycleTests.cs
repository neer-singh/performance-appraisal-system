using System.Net;
using System.Net.Http.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using MassTransit;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace AppraisalService.Tests;

public class Phase3AndPipLifecycleTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Employee = Guid.NewGuid();
    private static readonly Guid L1 = Guid.NewGuid();
    private static readonly Guid L2 = Guid.NewGuid();
    private static readonly Guid Admin = Guid.NewGuid();
    private static readonly Guid Peer1 = Guid.NewGuid();
    private static readonly Guid Peer2 = Guid.NewGuid();
    private static readonly Guid Peer3 = Guid.NewGuid();

    private static AppraisalDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppraisalDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static Phase3Service CreatePhase3(AppraisalDbContext db)
    {
        IConfigurationRoot config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Compensation:MaxIncrementPercent"] = "11"
        }).Build();
        return new Phase3Service(db, new TestOrg(), config);
    }

    [Fact]
    public async Task PeerFeedbackCalibrationAndCompensationLifecycleWorkEndToEnd()
    {
        using AppraisalDbContext db = CreateDb();
        Phase3Service service = CreatePhase3(db);

        // Nominate 3 peers, list, decide, and submit responses
        ServiceResult<List<PeerNominationDto>> nominated = await service.NominateAsync(
            Cycle, Employee, Employee, [AppRoles.Employee],
            new NominatePeersRequest([Peer1, Peer2, Peer3]), default);
        nominated.Success.Should().BeTrue();
        nominated.Data.Should().HaveCount(3);

        // Duplicate nomination blocked
        (await service.NominateAsync(Cycle, Employee, Employee, [AppRoles.Employee],
            new NominatePeersRequest([Peer1]), default)).StatusCode.Should().Be(409);

        // Self/manager nomination blocked
        (await service.NominateAsync(Cycle, Employee, Employee, [AppRoles.Employee],
            new NominatePeersRequest([Employee]), default)).StatusCode.Should().Be(400);

        ServiceResult<List<PeerNominationStatusDto>> myNoms = await service.GetMyNominationsAsync(
            Cycle, Employee, Employee, [AppRoles.Employee], default);
        myNoms.Data.Should().HaveCount(3);

        ServiceResult<List<PeerNominationDto>> forApproval = await service.GetNominationsForApprovalAsync(
            Cycle, Employee, L1, [AppRoles.Manager], default);
        forApproval.Data.Should().HaveCount(3);

        foreach (PeerNominationDto nom in nominated.Data!)
        {
            ServiceResult<PeerNominationDto> approved = await service.DecideNominationAsync(
                Cycle, nom.Id, L1, [AppRoles.Manager], true, default);
            approved.Success.Should().BeTrue();
        }

        // Duplicate decision returns 409
        (await service.DecideNominationAsync(Cycle, nominated.Data[0].Id, L1, [AppRoles.Manager], false, default))
            .StatusCode.Should().Be(409);

        ServiceResult<List<PeerFeedbackInvitationDto>> invs = await service.GetMyPeerInvitationsAsync(
            Cycle, Peer1, [AppRoles.Employee], default);
        invs.Data.Should().ContainSingle(x => x.HasSubmitted == false);

        foreach ((PeerNominationDto nom, Guid reviewerId) in nominated.Data.Zip([Peer1, Peer2, Peer3]))
        {
            ServiceResult<PeerNominationDto> submitted = await service.SubmitPeerFeedbackAsync(
                Cycle, nom.Id, reviewerId, [AppRoles.Employee],
                new SubmitPeerFeedbackRequest(5, "Consistently delivers strong outcomes"), default);
            submitted.Success.Should().BeTrue();
        }

        // Duplicate response returns 409; invalid score returns 400
        (await service.SubmitPeerFeedbackAsync(Cycle, nominated.Data[0].Id, Peer1, [AppRoles.Employee],
            new SubmitPeerFeedbackRequest(5, "Duplicate"), default)).StatusCode.Should().Be(409);
        (await service.SubmitPeerFeedbackAsync(Cycle, nominated.Data[0].Id, Peer1, [AppRoles.Employee],
            new SubmitPeerFeedbackRequest(9, "Invalid"), default)).StatusCode.Should().Be(400);

        // Calibration session + listing + audit
        ServiceResult<Guid> session = await service.CreateCalibrationSessionAsync(
            Cycle, Admin, [AppRoles.Admin], new CreateCalibrationSessionRequest("Org Calibration"), default);
        session.Success.Should().BeTrue();
        (await service.GetCalibrationSessionsAsync(Cycle, [AppRoles.Manager], default)).Data.Should().ContainSingle();
        (await service.AdjustCalibrationAsync(Cycle, session.Data, Employee, Admin, [AppRoles.Admin],
            "corr-1", new CalibrationAdjustmentRequest(3, 3, "High performer"), default)).Success.Should().BeTrue();
        (await service.GetCalibrationAsync(Cycle, session.Data, L1, [AppRoles.Manager], default)).Data.Should().ContainSingle();
        (await service.GetCalibrationAsync(Cycle, session.Data, Admin, [AppRoles.Admin], default)).Data.Should().ContainSingle();
        (await service.GetCalibrationAuditAsync(Cycle, session.Data, Employee, Admin, [AppRoles.Admin], default))
            .Data.Should().ContainSingle();

        // Compensation requires calibrated appraisal first
        (await service.RecommendCompensationAsync(Cycle, Employee, L1, [AppRoles.Manager],
            new CompensationRecommendationRequest(8m, true, "Merit raise"), default)).StatusCode.Should().Be(409);

        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = Cycle,
            EmployeeId = Employee,
            GoalPlanId = Guid.NewGuid(),
            Status = AppraisalReviewStatus.Calibrated,
            CompositeScore = 4.5m
        });
        await db.SaveChangesAsync();

        // Exceeding cap returns 400
        (await service.RecommendCompensationAsync(Cycle, Employee, L1, [AppRoles.Manager],
            new CompensationRecommendationRequest(15m, true, "Over cap"), default)).StatusCode.Should().Be(400);

        ServiceResult<CompensationRecommendationDto> rec = await service.RecommendCompensationAsync(
            Cycle, Employee, L1, [AppRoles.Manager],
            new CompensationRecommendationRequest(8.5m, true, "Strong delivery"), default);
        rec.Success.Should().BeTrue();
        rec.Data!.Status.Should().Be("PendingManager");

        // Duplicate recommendation returns 409
        (await service.RecommendCompensationAsync(Cycle, Employee, L1, [AppRoles.Manager],
            new CompensationRecommendationRequest(8m, false, "Dup"), default)).StatusCode.Should().Be(409);

        // Manager approval (by L2, not L1) and Admin approval
        (await service.DecideCompensationAsync(Cycle, rec.Data.Id, L1, [AppRoles.Manager], "manager",
            new CompensationDecisionRequest("Approve", "Self-approve blocked"), default)).StatusCode.Should().Be(403);

        ServiceResult<CompensationRecommendationDto> mgrApproved = await service.DecideCompensationAsync(
            Cycle, rec.Data.Id, L2, [AppRoles.Manager], "manager",
            new CompensationDecisionRequest("Approve", "L2 concurs"), default);
        mgrApproved.Success.Should().BeTrue();
        mgrApproved.Data!.Status.Should().Be("PendingAdmin");

        // Employee cannot see compensation before final Admin approval
        (await service.GetCompensationAsync(Cycle, Employee, Employee, [AppRoles.Employee], default))
            .StatusCode.Should().Be(404);

        ServiceResult<CompensationRecommendationDto> adminApproved = await service.DecideCompensationAsync(
            Cycle, rec.Data.Id, Admin, [AppRoles.Admin], "admin",
            new CompensationDecisionRequest("Approve", "Final HR sign-off"), default);
        adminApproved.Success.Should().BeTrue();
        adminApproved.Data!.Status.Should().Be("Approved");

        (await service.GetCompensationAsync(Cycle, Employee, Employee, [AppRoles.Employee], default))
            .Success.Should().BeTrue();
    }

    [Fact]
    public async Task PipMilestonesCheckInsCompleteAndCancelWorkCorrectly()
    {
        using AppraisalDbContext db = CreateDb();
        var service = new PipService(db, new TestOrg());

        ServiceResult<PipPlanDto> created = await service.CreateAsync(
            Cycle, Employee, L1, [AppRoles.Manager],
            new CreatePipRequest("Improve reliability", "Zero Sev1", "D30", "D60", "D90"), default);
        Guid planId = created.Data!.Id;

        await service.AcknowledgeAsync(Cycle, planId, Employee, [AppRoles.Employee],
            new PipAcknowledgementRequest("Acknowledged"), default);
        await service.CosignAsync(Cycle, planId, Admin, [AppRoles.Admin], default);

        // Check-in requires valid note and belonging milestone
        (await service.AddCheckInAsync(Cycle, planId, L1, [AppRoles.Manager],
            new CreatePipCheckInRequest(Guid.NewGuid(), "Bad milestone"), default)).StatusCode.Should().Be(400);

        ServiceResult<PipCheckInDto> checkIn = await service.AddCheckInAsync(
            Cycle, planId, L1, [AppRoles.Manager],
            new CreatePipCheckInRequest(created.Data.Milestones[0].Id, "Good first check-in"), default);
        checkIn.Success.Should().BeTrue();

        // Completing before all milestones are Completed returns 409
        (await service.CompleteAsync(Cycle, planId, L1, [AppRoles.Manager],
            new PipDecisionRequest("Done"), default)).StatusCode.Should().Be(409);

        foreach (PipMilestoneDto m in created.Data.Milestones)
        {
            ServiceResult<PipMilestoneDto> updated = await service.UpdateMilestoneAsync(
                Cycle, planId, m.Id, L1, [AppRoles.Manager],
                new UpdatePipMilestoneRequest("Completed", $"Updated {m.DayNumber}"), default);
            updated.Success.Should().BeTrue();
        }

        // Cannot reopen completed milestone
        (await service.UpdateMilestoneAsync(Cycle, planId, created.Data.Milestones[0].Id, L1, [AppRoles.Manager],
            new UpdatePipMilestoneRequest("InProgress", null), default)).StatusCode.Should().Be(409);

        ServiceResult<PipPlanDto> completed = await service.CompleteAsync(
            Cycle, planId, L1, [AppRoles.Manager], new PipDecisionRequest("All milestones met"), default);
        completed.Success.Should().BeTrue();
        completed.Data!.Status.Should().Be("Completed");

        // Second PIP can be cancelled
        ServiceResult<PipPlanDto> second = await service.CreateAsync(
            Cycle, Employee, L1, [AppRoles.Manager],
            new CreatePipRequest("Second plan", "Criteria", "D30", "D60", "D90"), default);
        ServiceResult<PipPlanDto> cancelled = await service.CancelAsync(
            Cycle, second.Data!.Id, Admin, [AppRoles.Admin], new PipDecisionRequest("Role changed"), default);
        cancelled.Success.Should().BeTrue();
        cancelled.Data!.Status.Should().Be("Cancelled");
    }

    [Fact]
    public async Task GoalLockingEnforcesAdminRoleAndApprovedState()
    {
        using AppraisalDbContext db = CreateDb();
        var goalService = new GoalAppService(
            db, new TestOrg(), new NoopPublishEndpoint(), NullLogger<GoalAppService>.Instance);
        await goalService.SaveDraftAsync(Cycle, Employee, AppRoles.Employee, "corr",
            new SaveGoalPlanRequest([
                new KraInput("Reliability", "Uptime", 100m,
                    [new KpiInput("SLA", "99.9", "%", "Datadog")])
            ]), default);
        await goalService.SubmitAsync(Cycle, Employee, AppRoles.Employee, "corr", default);
        await goalService.ReviewAsync(Cycle, Employee, L1, "Kavita", [AppRoles.Manager], "corr",
            new ReviewGoalPlanRequest("Approved", "Looks good"), default);

        (await goalService.LockAsync(Cycle, Employee, L1, [AppRoles.Manager], "corr", default))
            .StatusCode.Should().Be(403);
        ServiceResult<GoalPlanDto> locked = await goalService.LockAsync(
            Cycle, Employee, Admin, [AppRoles.Admin], "corr", default);
        locked.Success.Should().BeTrue();
        locked.Data!.Status.Should().Be("Locked");
    }

    private sealed class NoopPublishEndpoint : IPublishEndpoint
    {
        public ConnectHandle ConnectPublishObserver(IPublishObserver observer) => throw new NotSupportedException();
        public Task Publish<T>(T message, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
        public Task Publish<T>(T message, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
        public Task Publish<T>(T message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
        public Task Publish(object message, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task Publish(object message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task Publish(object message, Type messageType, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task Publish(object message, Type messageType, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task Publish<T>(object values, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
        public Task Publish<T>(object values, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
        public Task Publish<T>(object values, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class => Task.CompletedTask;
    }

    private sealed class TestOrg : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default)
        {
            if (userId == L1)
            {
                return Task.FromResult<OrgUserDto?>(new OrgUserDto(
                    L1, "EMP-003", "Kavita", "kavita@example.com", "Mgr", Guid.Empty, "Eng",
                    L2, "Niraj", "niraj@example.com", null, null, AppRoles.Manager));
            }

            if (userId == L2)
            {
                return Task.FromResult<OrgUserDto?>(new OrgUserDto(
                    L2, "EMP-002", "Niraj", "niraj@example.com", "Dir", Guid.Empty, "Eng",
                    null, null, null, null, null, AppRoles.Manager));
            }

            return Task.FromResult<OrgUserDto?>(new OrgUserDto(
                userId, "EMP-004", "Aarav", "aarav@example.com", "SWE", Guid.Empty, "Eng",
                L1, "Kavita", "kavita@example.com", L2, "Niraj", AppRoles.Employee));
        }

        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(cycleId == Cycle
                ? new OrgCycleDto(Cycle, "FY 2026-27", "FY 2026-27", "Active", 1, 8)
                : null);

        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(new OrgDepartmentDto(departmentId, "Engineering", "ENG"));

        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(
                managerId == L1 && employeeId == Employee
                    ? new CanManageDto(true, "L1")
                    : managerId == L2 && employeeId == Employee
                        ? new CanManageDto(true, "L2")
                        : new CanManageDto(false, "None"));

        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid managerId, Guid cycleId, bool includeAllForAdmin = false, CancellationToken ct = default) =>
            Task.FromResult<List<OrgUserDto>>([
                new(Employee, "EMP-004", "Aarav", "aarav@example.com", "SWE", Guid.Empty, "Eng",
                    L1, "Kavita", "kavita@example.com", L2, "Niraj", AppRoles.Employee)
            ]);
    }
}
