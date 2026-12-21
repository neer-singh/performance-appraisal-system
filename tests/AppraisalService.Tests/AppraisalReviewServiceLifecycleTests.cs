using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace AppraisalService.Tests;

public class AppraisalReviewServiceLifecycleTests
{
    private static readonly Guid CycleId = Guid.NewGuid();
    private static readonly Guid EmployeeId = Guid.NewGuid();
    private static readonly Guid L1ManagerId = Guid.NewGuid();
    private static readonly Guid L2ManagerId = Guid.NewGuid();
    private static readonly Guid DepartmentId = Guid.NewGuid();

    [Fact]
    public async Task FrameworkCanBeReplacedOrDeletedByAdminUntilAReviewUsesIt()
    {
        using AppraisalDbContext db = CreateDb();
        AppraisalReviewService service = CreateService(db, new ReviewOrgClient());
        var admin = Guid.NewGuid();
        var request = new SaveCompetencyFrameworkRequest("Core", null, null, true,
            [.. Enumerable.Range(1, 4).Select(i => new CompetencyItemInput($"Skill {i}", "", "1: Low; 5: High", i))]);

        async Task<Guid> Create() => (await service.SaveFrameworkAsync(admin, PermissionCatalog.Defaults(AppRoles.Admin), request, default)).Data!.Id;
        async Task<int> Change(Guid id, SaveCompetencyFrameworkRequest? replacement, string? reason, string role = AppRoles.Admin) =>
            (await service.ChangeFrameworkAsync(id, admin, PermissionCatalog.Defaults(role), replacement, reason, default)).StatusCode;

        Guid first = await Create();
        (await Change(first, null, "Not needed", AppRoles.Manager)).Should().Be(403);
        (await Change(first, null, "no")).Should().Be(400);
        (await Change(first, null, null)).Should().Be(400);
        (await Change(Guid.NewGuid(), null, "Not needed")).Should().Be(404);
        (await Change(first, request with { Name = "" }, null)).Should().Be(400);
        db.CompetencyFrameworks.Single(x => x.Id == first).IsActive.Should().BeTrue();

        (await Change(first, request with { Name = "Core v2" }, null)).Should().Be(200);
        db.CompetencyFrameworks.Single(x => x.Id == first).IsActive.Should().BeFalse();
        Guid second = db.CompetencyFrameworks.Single(x => x.IsActive).Id;
        (await Change(second, null, "Not needed")).Should().Be(200);
        (await Change(second, null, "Not needed")).Should().Be(404);
        db.AuditLogs.Select(x => x.Action).Should()
            .Contain(["CompetencyFrameworkReplaced", "CompetencyFrameworkDeleted"]);

        Guid used = await Create();
        Guid itemId = db.CompetencyFrameworks.Include(x => x.Items).Single(x => x.Id == used).Items.First().Id;
        db.CompetencyRatings.Add(new CompetencyRating { Id = Guid.NewGuid(), CompetencyItemId = itemId });
        await db.SaveChangesAsync();
        (await Change(used, null, "Not needed")).Should().Be(409);
        // A list that reviews already use can be replaced by a new one, but not deleted.
        (await Change(used, request, null)).Should().Be(200);
        db.CompetencyFrameworks.Single(x => x.Id == used).IsActive.Should().BeFalse();
    }

    [Fact]
    public async Task EmployeeSeesManagerReviewsOnlyAfterCalibration()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new ReviewOrgClient();
        AppraisalReviewService service = CreateService(db, org);
        var kraId = Guid.NewGuid();
        db.GoalPlans.Add(new GoalPlan
        {
            Id = Guid.NewGuid(),
            CycleId = CycleId,
            EmployeeId = EmployeeId,
            Status = GoalPlanStatus.Approved,
            Kras = { new Kra { Id = kraId, Title = "Reliability", Weightage = 100m } }
        });
        await db.SaveChangesAsync();

        ServiceResult<AppraisalReviewDto> saved = await service.SaveSelfDraftAsync(
            CycleId, EmployeeId, EmployeeId, AppRoles.Employee, "corr",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(kraId, "Delivered the reliability target.", 3)]),
            default);
        saved.Success.Should().BeTrue();
        saved.Data!.Status.Should().Be(AppraisalReviewStatus.SelfDraft.ToString());
        db.GoalPlans.Single().Status.Should().Be(GoalPlanStatus.Locked);

        ServiceResult<AppraisalReviewDto> submitted = await service.SubmitSelfAsync(
            CycleId, EmployeeId, EmployeeId, AppRoles.Employee, "corr", default);
        submitted.Success.Should().BeTrue();
        submitted.Data!.Status.Should().Be(AppraisalReviewStatus.SelfSubmitted.ToString());

        var managerReview = new SubmitManagerReviewRequest(
            [new ManagerKraRatingInput(kraId, 4, "Strong execution.")], [], "Strength", "Growth", null,
            "Exceeds Expectations", "Great half-year", "Azure training");
        (await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "corr", ReviewLevel.L1,
            managerReview with { OverallRating = "Amazing" }, default)).StatusCode.Should().Be(400);
        ServiceResult<AppraisalReviewDto> l1 = await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "corr", ReviewLevel.L1, managerReview, default);
        l1.Success.Should().BeTrue();
        l1.Data!.Status.Should().Be(AppraisalReviewStatus.L1Submitted.ToString());
        l1.Data.KraCompositeScore.Should().Be(4m);

        ServiceResult<AppraisalReviewDto> l2 = await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L2ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "corr", ReviewLevel.L2,
            managerReview with
            {
                KraRatings = [new ManagerKraRatingInput(kraId, 5, "Skip-level assessment.")],
                PrivateNote = "Confidential discussion"
            }, default);
        l2.Success.Should().BeTrue();
        l2.Data!.Status.Should().Be(AppraisalReviewStatus.L2Submitted.ToString());

        ServiceResult<AppraisalReviewDto> hidden = await service.GetReviewAsync(
            CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), default);
        hidden.Data!.CompositeScore.Should().BeNull();
        hidden.Data.L1Strengths.Should().BeNull();
        hidden.Data.ManagerKraRatings.Should().BeEmpty();

        ServiceResult<List<L2PrivateNoteDto>> privateNotes = await service.GetPrivateNotesAsync(
            CycleId, EmployeeId, L2ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), default);
        privateNotes.Success.Should().BeTrue();
        privateNotes.Data.Should().ContainSingle().Which.Note.Should().Be("Confidential discussion");
        (await service.GetPrivateNotesAsync(CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), default))
            .StatusCode.Should().Be(403);
        ServiceResult<List<L2PrivateNoteDto>> noReview = await service.GetPrivateNotesAsync(
            CycleId, Guid.NewGuid(), L2ManagerId, PermissionCatalog.Defaults(AppRoles.Admin), default);
        noReview.Data.Should().BeEmpty();

        ServiceResult<AppraisalReviewDto> calibrated = await service.CalibrateAsync(
            CycleId, EmployeeId, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Admin), "corr", default);
        calibrated.Success.Should().BeTrue();
        calibrated.Data!.Status.Should().Be(AppraisalReviewStatus.Calibrated.ToString());

        ServiceResult<AppraisalReviewDto> visible = await service.GetReviewAsync(
            CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), default);
        // After calibration the review is final and the employee sees the whole form.
        visible.Data!.CompositeScore.Should().NotBeNull();
        visible.Data.L2Strengths.Should().Be("Strength");
        visible.Data.ManagerKraRatings.Should().NotBeEmpty();
        // The closing part of the review form is saved with the review and shown to the employee once it is final.
        ServiceResult<AppraisalReviewDto> managerView = await service.GetReviewAsync(
            CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), default);
        managerView.Data!.OverallRating.Should().Be("Exceeds Expectations");
        managerView.Data.OverallComments.Should().Be("Great half-year");
        managerView.Data.DevelopmentPlan.Should().Be("Azure training");
        visible.Data.OverallRating.Should().Be("Exceeds Expectations");
        visible.Data.DevelopmentPlan.Should().Be("Azure training");

        // Each side signs once. The employee can sign only after calibration.
        ServiceResult<AppraisalReviewDto> managerSigned = await service.SignReviewAsync(
            CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "Manager", "corr", default);
        managerSigned.Success.Should().BeTrue();
        managerSigned.Data!.ManagerSignedAtUtc.Should().NotBeNull();
        (await service.SignReviewAsync(CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "Manager", "corr", default))
            .StatusCode.Should().Be(409);
        (await service.SignReviewAsync(CycleId, EmployeeId, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Manager), "Manager", "corr", default))
            .StatusCode.Should().Be(403);
        ServiceResult<AppraisalReviewDto> employeeSigned = await service.SignReviewAsync(
            CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), "Employee", "corr", default);
        employeeSigned.Success.Should().BeTrue();
        employeeSigned.Data!.EmployeeSignedAtUtc.Should().NotBeNull();
        employeeSigned.Data.OverallRating.Should().Be("Exceeds Expectations");
        (await service.SignReviewAsync(CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), "Employee", "corr", default))
            .StatusCode.Should().Be(409);
        db.AuditLogs.Select(x => x.Action).Should().Contain(
            ["GoalsAutoLockedForAppraisal", "SelfAppraisalDraftSaved", "SelfAppraisalSubmitted",
                "L1ReviewSubmitted", "L2ReviewSubmitted", "AppraisalCalibrated"]);
    }

    [Fact]
    public async Task ReviewAccessAndFrameworkValidationRejectInvalidRequestsWithoutPersistence()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new ReviewOrgClient();
        AppraisalReviewService service = CreateService(db, org);

        (await service.GetFrameworksAsync(null, "Intern", default)).StatusCode.Should().Be(400);
        (await service.SaveFrameworkAsync(EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee),
            new SaveCompetencyFrameworkRequest("Framework", null, null, true, []), default))
            .StatusCode.Should().Be(403);
        (await service.SaveFrameworkAsync(Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Admin),
            new SaveCompetencyFrameworkRequest("Framework", null, null, true, []), default))
            .StatusCode.Should().Be(400);

        ServiceResult<CompetencyFrameworkDto> created = await service.SaveFrameworkAsync(
            Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Admin),
            new SaveCompetencyFrameworkRequest("  Engineering  ", " Employee ", DepartmentId, true,
            [
                new CompetencyItemInput("Ownership", "", "Own outcomes.", 3),
                new CompetencyItemInput("Collaboration", "", "Work together.", 1),
                new CompetencyItemInput("Communication", "", "Communicate clearly.", 2),
                new CompetencyItemInput("Learning", "", "Keep learning.", 0)
            ]), default);

        created.Success.Should().BeTrue();
        created.Data!.Name.Should().Be("Engineering");
        created.Data.Role.Should().Be(AppRoles.Employee);
        created.Data.Items.Select(x => x.SortOrder).Should().Equal(0, 1, 2, 3);
        (await service.GetFrameworksAsync(DepartmentId, AppRoles.Employee, default))
            .Data.Should().ContainSingle().Which.Id.Should().Be(created.Data.Id);
        (await service.GetFrameworksAsync(Guid.NewGuid(), AppRoles.Employee, default)).Data.Should().BeEmpty();
        (await service.GetFrameworksAsync(DepartmentId, AppRoles.Manager, default)).Data.Should().BeEmpty();

        ServiceResult<AppraisalReviewDto> forbidden = await service.GetReviewAsync(
            CycleId, EmployeeId, Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Employee), default);
        forbidden.StatusCode.Should().Be(403);
        db.CompetencyFrameworks.Should().ContainSingle();
        db.CompetencyItems.Should().HaveCount(4);
    }

    [Fact]
    public async Task ManagerReviewRequiresCycleAssignmentAndL2PrivateNote()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new ReviewOrgClient { IncludeEmployeeInTree = false };
        AppraisalReviewService service = CreateService(db, org);
        var kraId = Guid.NewGuid();
        db.GoalPlans.Add(new GoalPlan
        {
            Id = Guid.NewGuid(),
            CycleId = CycleId,
            EmployeeId = EmployeeId,
            Status = GoalPlanStatus.Locked,
            Kras = { new Kra { Id = kraId, Title = "Delivery", Weightage = 100m } }
        });
        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = CycleId,
            EmployeeId = EmployeeId,
            GoalPlanId = db.GoalPlans.Local.Single().Id,
            Status = AppraisalReviewStatus.SelfSubmitted
        });
        await db.SaveChangesAsync();

        var request = new SubmitManagerReviewRequest(
            [new ManagerKraRatingInput(kraId, 4, null)], [], null, null, null);
        ServiceResult<AppraisalReviewDto> outsideSnapshot = await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L1ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "", ReviewLevel.L1, request, default);
        outsideSnapshot.StatusCode.Should().Be(403);

        org.IncludeEmployeeInTree = true;
        ServiceResult<AppraisalReviewDto> l2WithoutNote = await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L2ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "", ReviewLevel.L2, request, default);
        l2WithoutNote.StatusCode.Should().Be(409);

        db.AppraisalReviews.Single().Status = AppraisalReviewStatus.L1Submitted;
        await db.SaveChangesAsync();
        ServiceResult<AppraisalReviewDto> missingNote = await service.SubmitManagerReviewAsync(
            CycleId, EmployeeId, L2ManagerId, PermissionCatalog.Defaults(AppRoles.Manager), "", ReviewLevel.L2, request, default);
        missingNote.StatusCode.Should().Be(400);
    }

    [Fact]
    public async Task ReviewsCanSkipTheSelfAppraisalAndBeSentBackStepByStep()
    {
        using AppraisalDbContext db = CreateDb();
        var flow = new ReviewFlowService(db, new ReviewOrgClient(), new AppraisalServiceBranchCoverageTests.NoopBus());
        IReadOnlyCollection<string> manager = PermissionCatalog.Defaults(AppRoles.Manager);
        IReadOnlyCollection<string> admin = PermissionCatalog.Defaults(AppRoles.Admin);
        var why = new ReviewReasonRequest("Please look again");

        Task<ServiceResult<ReviewFlowDto>> Skip(Guid actor, ReviewReasonRequest request) =>
            flow.SkipSelfAsync(CycleId, EmployeeId, actor, manager, "corr", request, default);
        Task<ServiceResult<ReviewFlowDto>> Back(Guid actor, IReadOnlyCollection<string> permissions) =>
            flow.SendBackAsync(CycleId, EmployeeId, actor, "Sender", permissions, "corr", why, default);

        (await Skip(L1ManagerId, new ReviewReasonRequest("no"))).StatusCode.Should().Be(400);
        (await Skip(L2ManagerId, why)).StatusCode.Should().Be(403);
        (await Skip(L1ManagerId, why)).StatusCode.Should().Be(409);
        (await Back(L1ManagerId, manager)).StatusCode.Should().Be(404);
        db.GoalPlans.Add(new GoalPlan { Id = Guid.NewGuid(), CycleId = CycleId, EmployeeId = EmployeeId, Status = GoalPlanStatus.Approved });
        await db.SaveChangesAsync();
        (await Skip(L1ManagerId, why)).Data!.Status.Should().Be("SelfSubmitted");
        (await Skip(L1ManagerId, why)).StatusCode.Should().Be(409);
        // There is no self-appraisal to give back.
        (await Back(L1ManagerId, manager)).StatusCode.Should().Be(409);

        AppraisalReview review = db.AppraisalReviews.Single();
        review.SelfSkippedReason = null;
        await db.SaveChangesAsync();
        (await Back(L2ManagerId, manager)).StatusCode.Should().Be(403);
        (await Back(L1ManagerId, manager)).Data!.Status.Should().Be("SelfDraft");
        review.ReturnReason.Should().Be("Please look again");
        review.ReturnedByName.Should().Be("Sender");

        review.Status = AppraisalReviewStatus.L1Submitted;
        await db.SaveChangesAsync();
        (await Back(L1ManagerId, manager)).StatusCode.Should().Be(403);
        (await Back(L2ManagerId, manager)).Data!.Status.Should().Be("SelfSubmitted");
        // What the senior manager told the manager stays between them.
        AppraisalReviewService reviews = CreateService(db, new ReviewOrgClient());
        (await reviews.GetReviewAsync(CycleId, EmployeeId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), default))
            .Data!.ReturnReason.Should().BeNull();
        (await reviews.GetReviewAsync(CycleId, EmployeeId, L1ManagerId, manager, default))
            .Data!.ReturnReason.Should().Be("Please look again");

        review.Status = AppraisalReviewStatus.L2Submitted;
        await db.SaveChangesAsync();
        (await Back(L2ManagerId, manager)).StatusCode.Should().Be(403);
        (await Back(Guid.NewGuid(), admin)).Data!.Status.Should().Be("SelfSubmitted");

        (await flow.GetTeamAsync(CycleId, L1ManagerId, manager, default)).Data!.Should().ContainSingle(x => x.EmployeeId == EmployeeId);
        (await flow.GetTeamAsync(CycleId, EmployeeId, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        db.AuditLogs.Count().Should().Be(4);
    }

    private static AppraisalDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static AppraisalReviewService CreateService(AppraisalDbContext db, ReviewOrgClient org) =>
        new(db, org, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "70",
            ["AppraisalScoring:CompetencyWeightPercent"] = "30"
        }).Build());

    private sealed class ReviewOrgClient : IOrgClient
    {
        public bool IncludeEmployeeInTree { get; set; } = true;

        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) =>
            Task.FromResult<OrgUserDto?>(userId == EmployeeId
                ? new OrgUserDto(EmployeeId, "EMP-1", "Employee", "employee@example.com", "Engineer",
                    DepartmentId, "Engineering", L1ManagerId, "L1", "l1@example.com", L2ManagerId, "L2", AppRoles.Employee)
                : userId == L2ManagerId
                    ? new OrgUserDto(L2ManagerId, "MGR-2", "L2", "l2@example.com", "Manager",
                        DepartmentId, "Engineering", null, null, null, null, null, AppRoles.Manager)
                    : null);

        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(cycleId == CycleId
                ? new OrgCycleDto(CycleId, "Cycle", "FY", "Active", 1, 8)
                : null);

        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(departmentId == DepartmentId
                ? new OrgDepartmentDto(DepartmentId, "Engineering", "ENG")
                : null);

        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(new CanManageDto(
                employeeId == EmployeeId && (managerId == L1ManagerId || managerId == L2ManagerId),
                managerId == L1ManagerId ? "L1" : managerId == L2ManagerId ? "L2" : "None"));

        public Task<List<OrgUserDto>> GetReportingTreeAsync(
            Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default) =>
            Task.FromResult(IncludeEmployeeInTree || includeAllForAdmin
                ? new List<OrgUserDto>
                {
                    new(EmployeeId, "EMP-1", "Employee", "employee@example.com", "Engineer",
                        DepartmentId, "Engineering", L1ManagerId, "L1", "l1@example.com",
                        L2ManagerId, "L2", AppRoles.Employee)
                }
                : []);
    }
}
