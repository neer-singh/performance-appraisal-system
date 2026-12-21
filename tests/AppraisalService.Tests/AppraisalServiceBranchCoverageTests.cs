using System.Net;
using System.Net.Http.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using MassTransit;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace AppraisalService.Tests;

public class AppraisalServiceBranchCoverageTests
{
    private static readonly Guid ActiveCycle = Guid.NewGuid();
    private static readonly Guid DraftCycle = Guid.NewGuid();
    private static readonly Guid EmpId = Guid.NewGuid();
    private static readonly Guid OtherEmpId = Guid.NewGuid();
    private static readonly Guid L1Id = Guid.NewGuid();
    private static readonly Guid L2Id = Guid.NewGuid();
    private static readonly Guid AdminId = Guid.NewGuid();
    private static readonly Guid Peer1Id = Guid.NewGuid();
    private static readonly Guid MissingUserId = Guid.NewGuid();
    private static readonly Guid NoEmailEmpId = Guid.NewGuid();
    private static readonly Guid DeptId = Guid.NewGuid();

    private static AppraisalDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppraisalDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static SaveGoalPlanRequest SingleKraRequest(decimal weight = 100m, bool withKpi = true) =>
        new([
            new KraInput("Architecture", "Platform reliability", weight,
                withKpi ? [new KpiInput("Uptime", "99.9", "%", "Telemetry")] : [])
        ]);

    [Fact]
    public async Task GoalAppServiceGuardAndHierarchyBranchesReturnExpectedResults()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new BranchOrg();
        var svc = new GoalAppService(db, org, new NoopBus(), NullLogger<GoalAppService>.Instance);

        (await svc.SaveDraftAsync(Guid.NewGuid(), EmpId, AppRoles.Employee, "c1", SingleKraRequest(), default))
            .StatusCode.Should().Be(404);
        (await svc.SaveDraftAsync(DraftCycle, EmpId, AppRoles.Employee, "c1", SingleKraRequest(), default))
            .StatusCode.Should().Be(409);
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", new SaveGoalPlanRequest([]), default))
            .StatusCode.Should().Be(400);

        (await svc.SubmitAsync(Guid.NewGuid(), EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(404);
        (await svc.SubmitAsync(DraftCycle, EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(409);
        (await svc.SubmitAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(400);

        // A goal needs no measures or weightage: a plan with only a title, category and description saves.
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", SingleKraRequest(50m, withKpi: false), default))
            .Success.Should().BeTrue();

        // Deleting the last KRA of a saved draft is allowed
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", new SaveGoalPlanRequest([]), default))
            .Success.Should().BeTrue();

        // Fix draft, submit, and cover review & unlock guard branches
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", SingleKraRequest(), default))
            .Success.Should().BeTrue();
        (await svc.ReviewAsync(ActiveCycle, EmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", "Ok"), default)).StatusCode.Should().Be(409);

        (await svc.SubmitAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", default)).Success.Should().BeTrue();
        // Not approved yet, so the employee can still edit, but not empty the plan
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", SingleKraRequest(), default))
            .Success.Should().BeTrue();
        (await svc.SaveDraftAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", new SaveGoalPlanRequest([]), default))
            .StatusCode.Should().Be(400);
        (await svc.SubmitAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(409);

        (await svc.ReviewAsync(ActiveCycle, EmpId, EmpId, "", PermissionCatalog.Defaults(AppRoles.Employee), "c1",
            new ReviewGoalPlanRequest("Approved", "No"), default)).StatusCode.Should().Be(403);
        (await svc.ReviewAsync(ActiveCycle, EmpId, EmpId, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", "Self"), default)).StatusCode.Should().Be(403);
        (await svc.ReviewAsync(ActiveCycle, OtherEmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", "IDOR"), default)).StatusCode.Should().Be(403);
        (await svc.ReviewAsync(ActiveCycle, OtherEmpId, L2Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", "Missing"), default)).StatusCode.Should().Be(404);

        // Approve, lock guard, then unlock with empty reviewer names
        Guid firstKra = (await svc.GetGoalPlanAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), default))
            .Data!.Kras[0].Id;
        (await svc.ReviewAsync(ActiveCycle, EmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("ChangesRequested", null, [new KraCommentInput(Guid.NewGuid(), "Unknown goal")]), default))
            .StatusCode.Should().Be(400);
        ServiceResult<GoalPlanDto> revised = await svc.ReviewAsync(ActiveCycle, EmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("ChangesRequested", null, [new KraCommentInput(firstKra, "Make the target measurable")]), default);
        revised.Success.Should().BeTrue();
        revised.Data!.Reviews[0].KraComments.Should().ContainSingle(x => x.KraId == firstKra && x.Comment == "Make the target measurable");
        (await svc.SubmitAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1", default)).Success.Should().BeTrue();
        (await svc.ReviewAsync(ActiveCycle, EmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", null, SeenUpdatedAtUtc: DateTime.UtcNow.AddDays(-1)), default))
            .StatusCode.Should().Be(409);
        (await svc.ReviewAsync(ActiveCycle, EmpId, L1Id, "", PermissionCatalog.Defaults(AppRoles.Manager), "c1",
            new ReviewGoalPlanRequest("Approved", null), default)).Success.Should().BeTrue();

        // A goal added after approval stays editable until the manager approves it
        ServiceResult<GoalPlanDto> added = await svc.AddGoalAsync(ActiveCycle, EmpId, AppRoles.Employee, "c1",
            new AddGoalRequest("Extra goal", "Objective", "Added later"), default);
        added.Success.Should().BeTrue();
        KraDto fresh = added.Data!.Kras[^1];
        fresh.EditRequestStatus.Should().Be("New");
        ServiceResult<GoalPlanDto> edited = await svc.EditGoalAsync(ActiveCycle, fresh.Id, EmpId,
            PermissionCatalog.Defaults(AppRoles.Employee), AppRoles.Employee, "c1", new EditGoalRequest("Extra goal v2", "Objective", "Changed"), default);
        edited.Data!.Kras[^1].EditRequestStatus.Should().Be("New");
        (await svc.DecideGoalEditAsync(ActiveCycle, fresh.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "", "c1",
            new GoalEditDecisionRequest(false), default)).StatusCode.Should().Be(400);
        ServiceResult<GoalPlanDto> decided = await svc.DecideGoalEditAsync(ActiveCycle, fresh.Id, L1Id,
            PermissionCatalog.Defaults(AppRoles.Manager), "", "c1", new GoalEditDecisionRequest(true), default);
        decided.Data!.Kras[^1].EditRequestStatus.Should().Be("None");
        (await svc.EditGoalAsync(ActiveCycle, fresh.Id, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), AppRoles.Employee,
            "c1", new EditGoalRequest("Extra goal v3", "Objective", "Again"), default)).StatusCode.Should().Be(409);

        // GetTeamGoalsAsync covers L1, L2+, Admin, Employee(403), and missing plan NotStarted
        (await svc.GetTeamGoalsAsync(ActiveCycle, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        ServiceResult<List<TeamGoalRowDto>> mgrTeam = await svc.GetTeamGoalsAsync(ActiveCycle, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), default);
        mgrTeam.Success.Should().BeTrue();
        mgrTeam.Data.Should().HaveCount(2);
        mgrTeam.Data!.Should().Contain(r => r.Relationship == "Direct (L1)");
        mgrTeam.Data!.Should().Contain(r => r.Relationship == "Skip-Level (L2+)" && r.Status == "NotStarted");
        ServiceResult<List<TeamGoalRowDto>> adminTeam = await svc.GetTeamGoalsAsync(ActiveCycle, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default);
        adminTeam.Data!.Should().OnlyContain(r => r.Relationship == "Other team");

        // GoalStateMachine direct edge checks
        IReadOnlyList<string> gsmErrs = GoalStateMachine.ValidateForSubmit(
            [new Kra { Title = " ", Weightage = 0m, Kpis = [] }], minKras: 2, maxKras: 0);
        gsmErrs.Should().HaveCountGreaterThanOrEqualTo(3);
    }

    [Fact]
    public async Task AppraisalReviewServiceValidationAndLifecycleGuardsReturnExpectedErrors()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new BranchOrg();
        IConfiguration cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "70",
            ["AppraisalScoring:CompetencyWeightPercent"] = "30"
        }).Build();
        var svc = new AppraisalReviewService(db, org, cfg, new NoopBus());

        // Invalid weights configuration throws
        IConfiguration badCfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "60",
            ["AppraisalScoring:CompetencyWeightPercent"] = "60"
        }).Build();
        Action badWeights = () => _ = new AppraisalReviewService(db, org, badCfg);
        badWeights.Should().Throw<InvalidOperationException>();

        // Framework guards
        (await svc.GetFrameworksAsync(null, new string('r', 70), default)).StatusCode.Should().Be(400);
        (await svc.SaveFrameworkAsync(AdminId, PermissionCatalog.Defaults(AppRoles.Admin), new SaveCompetencyFrameworkRequest(
            "Good Name", "BadRole", null, true,
            [.. Enumerable.Range(1, 4).Select(i => new CompetencyItemInput($"C{i}", "D", "A", i))]), default))
            .StatusCode.Should().Be(400);
        (await svc.SaveFrameworkAsync(AdminId, PermissionCatalog.Defaults(AppRoles.Admin), new SaveCompetencyFrameworkRequest(
            "Good Name", null, null, true,
            [new CompetencyItemInput("", "D", "A", 1), new CompetencyItemInput("C2", "D", "A", 2), new CompetencyItemInput("C3", "D", "A", 3), new CompetencyItemInput("C4", "D", "A", 4)]), default))
            .StatusCode.Should().Be(400);
        (await svc.SaveFrameworkAsync(AdminId, PermissionCatalog.Defaults(AppRoles.Admin), new SaveCompetencyFrameworkRequest(
            "Good Name", null, Guid.NewGuid(), true,
            [.. Enumerable.Range(1, 4).Select(i => new CompetencyItemInput($"C{i}", "D", "A", i))]), default))
            .StatusCode.Should().Be(400);

        // Seed 1 active framework with 4 items and 1 locked goal plan
        ServiceResult<CompetencyFrameworkDto> fw = await svc.SaveFrameworkAsync(AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new SaveCompetencyFrameworkRequest("Core", null, null, true,
                [.. Enumerable.Range(1, 4).Select(i => new CompetencyItemInput($"C{i}", "D", "A", i))]), default);
        List<Guid> compIds = [.. fw.Data!.Items.Select(x => x.Id)];

        var kraId = Guid.NewGuid();
        var plan = new GoalPlan
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = EmpId,
            Status = GoalPlanStatus.Approved,
            Kras = { new Kra { Id = kraId, Title = "Reliability", Weightage = 100m } }
        };
        db.GoalPlans.Add(plan);
        await db.SaveChangesAsync();

        // SaveSelfDraft guards
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, L1Id, AppRoles.Employee, "c1",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(kraId, "Ok", 3)]), default)).StatusCode.Should().Be(403);
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(kraId, "Ok", 3)],
                [new CompetencyRatingInput(compIds[0], 3, new string('x', 2005))]), default)).StatusCode.Should().Be(400);
        (await svc.SaveSelfDraftAsync(ActiveCycle, OtherEmpId, OtherEmpId, AppRoles.Employee, "c1",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(kraId, "Ok", 3)]), default)).StatusCode.Should().Be(409);
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(kraId, "Ok", 3)],
                [new CompetencyRatingInput(compIds[0], 3, "Only one")]), default)).StatusCode.Should().Be(400);
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(Guid.NewGuid(), "Wrong goal", 3)],
                [.. compIds.Select(id => new CompetencyRatingInput(id, 4, null))]), default)).StatusCode.Should().Be(400);

        // Save valid self draft, re-save to cover update path, and submit guards
        (await svc.SubmitSelfAsync(ActiveCycle, EmpId, L1Id, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(403);
        (await svc.SubmitSelfAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(404);

        var validSelf = new SaveSelfAppraisalRequest(
            [new GoalSelfRatingInput(kraId, "Strong uptime", 4)],
            [.. compIds.Select(id => new CompetencyRatingInput(id, 4, "Consistent"))]);
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", validSelf, default)).Success.Should().BeTrue();
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", validSelf, default)).Success.Should().BeTrue();
        (await svc.SubmitSelfAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", default)).Success.Should().BeTrue();
        (await svc.SaveSelfDraftAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", validSelf, default)).StatusCode.Should().Be(409);
        (await svc.SubmitSelfAsync(ActiveCycle, EmpId, EmpId, AppRoles.Employee, "c1", default)).StatusCode.Should().Be(409);

        // SubmitManagerReview guards
        var validMgr = new SubmitManagerReviewRequest(
            [new ManagerKraRatingInput(kraId, 4, "Solid")],
            [.. compIds.Select(id => new CompetencyRatingInput(id, 4, "Good"))],
            "Strengths", "Growth", null);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), "c1", ReviewLevel.L1, validMgr, default)).StatusCode.Should().Be(403);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, EmpId, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1, validMgr, default)).StatusCode.Should().Be(403);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, Guid.NewGuid(), L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1, validMgr, default)).StatusCode.Should().Be(404);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1, validMgr, default)).StatusCode.Should().Be(403);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1,
            validMgr with { Strengths = new string('s', 4005) }, default)).StatusCode.Should().Be(400);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1,
            validMgr with { KraRatings = [] }, default)).StatusCode.Should().Be(400);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1,
            validMgr with { CompetencyRatings = [new CompetencyRatingInput(compIds[0], 9, null)] }, default)).StatusCode.Should().Be(400);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1,
            validMgr with { CompetencyRatings = [new CompetencyRatingInput(Guid.NewGuid(), 4, null)] }, default)).StatusCode.Should().Be(400);
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1,
            validMgr with { CompetencyRatings = [new CompetencyRatingInput(compIds[0], 4, null)] }, default)).StatusCode.Should().Be(400);

        // Calibrate guards + success
        (await svc.CalibrateAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Manager), "c1", default)).StatusCode.Should().Be(403);
        (await svc.CalibrateAsync(ActiveCycle, OtherEmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1", default)).StatusCode.Should().Be(404);
        (await svc.CalibrateAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1", default)).StatusCode.Should().Be(409);

        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L1, validMgr, default)).Success.Should().BeTrue();
        (await svc.SubmitManagerReviewAsync(ActiveCycle, EmpId, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), "c1", ReviewLevel.L2,
            validMgr with { PrivateNote = "Confidential L2 summary" }, default)).Success.Should().BeTrue();
        (await svc.CalibrateAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1", default)).Success.Should().BeTrue();
        (await svc.CalibrateAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1", default)).StatusCode.Should().Be(409);
    }

    [Fact]
    public async Task Phase3AndPipGuardBranchesAndProductionStartupWorkCorrectly()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new BranchOrg();
        IConfiguration cfg = new ConfigurationBuilder().AddInMemoryCollection([]).Build();
        var phase3 = new Phase3Service(db, org, cfg, new NoopBus());
        var pip = new PipService(db, org, new NoopBus());


        (await phase3.AdjustCalibrationAsync(ActiveCycle, Guid.NewGuid(), EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1",
            new CalibrationAdjustmentRequest(6, "Bad score"), default)).StatusCode.Should().Be(400);
        (await phase3.AdjustCalibrationAsync(ActiveCycle, Guid.NewGuid(), EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee), "c1",
            new CalibrationAdjustmentRequest(3, "No role"), default)).StatusCode.Should().Be(403);
        (await phase3.AdjustCalibrationAsync(Guid.NewGuid(), Guid.NewGuid(), EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1",
            new CalibrationAdjustmentRequest(3, "Bad cycle"), default)).StatusCode.Should().Be(404);
        (await phase3.AdjustCalibrationAsync(ActiveCycle, Guid.NewGuid(), EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "c1",
            new CalibrationAdjustmentRequest(3, "Missing session"), default)).StatusCode.Should().Be(404);

        (await phase3.DecideCompensationAsync(ActiveCycle, Guid.NewGuid(), AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "admin",
            new CompensationDecisionRequest("Approve", "Missing"), default)).StatusCode.Should().Be(404);

        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = EmpId,
            GoalPlanId = Guid.NewGuid(),
            Status = AppraisalReviewStatus.Calibrated
        });
        await db.SaveChangesAsync();
        ServiceResult<CompensationRecommendationDto> rec = await phase3.RecommendCompensationAsync(
            ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), new CompensationRecommendationRequest(6m, false, "Solid"), default);
        (await phase3.DecideCompensationAsync(ActiveCycle, rec.Data!.Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "manager",
            new CompensationDecisionRequest("Bad", ""), default)).StatusCode.Should().Be(400);
        (await phase3.DecideCompensationAsync(ActiveCycle, rec.Data.Id, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee), "manager",
            new CompensationDecisionRequest("Approve", "No"), default)).StatusCode.Should().Be(403);
        (await phase3.DecideCompensationAsync(ActiveCycle, rec.Data.Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "admin",
            new CompensationDecisionRequest("Approve", "Need L2"), default)).StatusCode.Should().Be(409);

        // Only a rejected recommendation can be made again, and a job title is kept only with a promotion.
        var again = new CompensationRecommendationRequest(5m, true, "Second try", "Lead");
        Task<ServiceResult<CompensationRecommendationDto>> Recommend(CompensationRecommendationRequest body) =>
            phase3.RecommendCompensationAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), body, default);
        (await Recommend(again)).StatusCode.Should().Be(409);
        db.CompensationRecommendations.Single(x => x.Id == rec.Data.Id).Status = CompensationStatus.Rejected;
        await db.SaveChangesAsync();
        CompensationRecommendationDto redone = (await Recommend(again)).Data!;
        redone.Status.Should().Be(CompensationStatus.PendingManager.ToString());
        redone.NewJobTitle.Should().Be("Lead");

        // PIP guards
        (await pip.CreateAsync(ActiveCycle, EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee),
            new CreatePipRequest("G", "S", PipSteps.Of("1", "2", "3")), default)).StatusCode.Should().Be(403);
        (await pip.CreateAsync(Guid.NewGuid(), EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreatePipRequest("G", "S", PipSteps.Of("1", "2", "3")), default)).StatusCode.Should().Be(404);
        (await pip.CreateAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreatePipRequest("", "S", PipSteps.Of("1", "2", "3")), default)).StatusCode.Should().Be(400);

        ServiceResult<PipPlanDto> pipCreated = await pip.CreateAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Improve reliability", "Zero Sev1s", PipSteps.Of("D30", "D60", "D90")), default);
        Guid pipId = pipCreated.Data!.Id;
        Guid msId = pipCreated.Data.Milestones[0].Id;

        (await pip.CreateAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipRequest("Duplicate", "S", PipSteps.Of("1", "2", "3")), default)).StatusCode.Should().Be(409);
        (await pip.AcknowledgeAsync(ActiveCycle, Guid.NewGuid(), EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Ack"), default)).StatusCode.Should().Be(404);
        (await pip.AcknowledgeAsync(ActiveCycle, pipId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new PipAcknowledgementRequest("Ack"), default)).StatusCode.Should().Be(403);
        (await pip.AcknowledgeAsync(ActiveCycle, pipId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Ack"), default)).StatusCode.Should().Be(409);
        (await pip.CosignAsync(ActiveCycle, Guid.NewGuid(), AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default)).StatusCode.Should().Be(404);
        (await pip.CosignAsync(ActiveCycle, pipId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        (await pip.UpdateMilestoneAsync(ActiveCycle, pipId, msId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new UpdatePipMilestoneRequest("Completed"), default)).StatusCode.Should().Be(409);

        (await pip.CosignAsync(ActiveCycle, pipId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default)).Success.Should().BeTrue();
        (await pip.AcknowledgeAsync(ActiveCycle, pipId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest(""), default)).StatusCode.Should().Be(400);
        (await pip.AcknowledgeAsync(ActiveCycle, pipId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Ack"), default)).Success.Should().BeTrue();
        (await pip.CosignAsync(ActiveCycle, pipId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default)).StatusCode.Should().Be(409);
        (await pip.UpdateMilestoneAsync(ActiveCycle, pipId, Guid.NewGuid(), L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new UpdatePipMilestoneRequest("Completed"), default)).StatusCode.Should().Be(404);
        (await pip.UpdateMilestoneAsync(ActiveCycle, pipId, msId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new UpdatePipMilestoneRequest("InProgress", "Employee cannot change"), default)).StatusCode.Should().Be(403);
        (await pip.CancelAsync(ActiveCycle, Guid.NewGuid(), AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new PipDecisionRequest("Missing"), default)).StatusCode.Should().Be(404);
        (await pip.CancelAsync(ActiveCycle, pipId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipDecisionRequest("No role"), default)).StatusCode.Should().Be(403);
        (await pip.CancelAsync(ActiveCycle, pipId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new PipDecisionRequest(""), default)).StatusCode.Should().Be(400);

        // Production gateway secret guard on WebApplicationFactory
        using var baseFactory = new AppraisalApiFactory();
        await using WebApplicationFactory<Program> weakProd = baseFactory.WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("InternalGateway:Secret", "short");
        });
        Action weakAct = () => weakProd.CreateClient();
        weakAct.Should().Throw<InvalidOperationException>().WithMessage("*32 characters*");

        await using WebApplicationFactory<Program> missingSecretProd = baseFactory.WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("InternalGateway:Secret", "");
        });
        Action missingAct = () => missingSecretProd.CreateClient();
        missingAct.Should().Throw<InvalidOperationException>().WithMessage("*must be configured*");
    }

    [Fact]
    public async Task OrgClientTimelineProgramHttpAndRemainingBranchesWorkCorrectly()
    {
        // OrgClient success & failure paths
        IConfigurationRoot missingCfg = new ConfigurationBuilder().Build();
        Action missingSecret = () => _ = new OrgClient(new HttpClient(), missingCfg);
        missingSecret.Should().Throw<InvalidOperationException>();

        IConfigurationRoot orgCfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["InternalGateway:Secret"] = "test-secret"
        }).Build();

        var errClient = new OrgClient(new HttpClient(new JsonStubHandler(HttpStatusCode.NotFound, "null"))
        {
            BaseAddress = new Uri("http://org-service:8080")
        }, orgCfg);
        (await errClient.GetUserAsync(EmpId)).Should().BeNull();
        (await errClient.GetCycleAsync(ActiveCycle)).Should().BeNull();
        (await errClient.GetDepartmentAsync(DeptId)).Should().BeNull();
        (await errClient.CanManageAsync(L1Id, EmpId, ActiveCycle)).CanManage.Should().BeFalse();
        (await errClient.GetReportingTreeAsync(L1Id, ActiveCycle, true)).Should().BeEmpty();

        var okUser = new OrgUserDto(EmpId, "E1", "Emp", "e@x.com", "SWE", DeptId, "Eng", L1Id, "L1", "l1@x.com", L2Id, "L2", AppRoles.Employee);
        var okClient = new OrgClient(new HttpClient(new RouterStubHandler(req =>
        {
            string p = req.RequestUri!.AbsolutePath;
            object payload = p.Contains("/users/") ? okUser
                : p.Contains("/cycles/") ? new OrgCycleDto(ActiveCycle, "C", "FY", "Active", 1, 8)
                : p.Contains("/departments/") ? new OrgDepartmentDto(DeptId, "Eng", "ENG")
                : p.Contains("/can-manage/") ? new CanManageDto(true, "L1")
                : new List<OrgUserDto> { okUser };
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(payload) };
        }))
        { BaseAddress = new Uri("http://org-service:8080") }, orgCfg);
        (await okClient.GetUserAsync(EmpId))!.Id.Should().Be(EmpId);
        (await okClient.GetCycleAsync(ActiveCycle))!.Id.Should().Be(ActiveCycle);
        (await okClient.GetDepartmentAsync(DeptId))!.Id.Should().Be(DeptId);
        (await okClient.CanManageAsync(L1Id, EmpId, ActiveCycle)).CanManage.Should().BeTrue();
        (await okClient.GetReportingTreeAsync(L1Id, ActiveCycle, false)).Should().ContainSingle();

        // GoalAppService GetTimelineAsync & missing-user notification fallbacks
        using AppraisalDbContext db = CreateDb();
        var org = new BranchOrg();
        var goals = new GoalAppService(db, org, new NoopBus(), NullLogger<GoalAppService>.Instance);
        (await goals.GetTimelineAsync(ActiveCycle, EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        (await goals.GetTimelineAsync(ActiveCycle, EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Manager), default)).StatusCode.Should().Be(403);
        (await goals.GetTimelineAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), default)).Success.Should().BeTrue();
        (await goals.GetTimelineAsync(ActiveCycle, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default)).Success.Should().BeTrue();

        // The employee never sees feedback activity about themselves; their manager does.
        db.AuditLogs.Add(new AuditLog { Id = Guid.NewGuid(), CycleId = ActiveCycle, EmployeeId = EmpId, ActorId = Peer1Id, Action = "FeedbackSubmitted" });
        await db.SaveChangesAsync();
        (await goals.GetTimelineAsync(ActiveCycle, EmpId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), default)).Data!
            .Should().NotContain(x => x.Action == "FeedbackSubmitted");

        await db.SaveChangesAsync();

        IConfiguration cfg = new ConfigurationBuilder().Build();
        var phase3 = new Phase3Service(db, org, cfg, new NoopBus());
        (await phase3.CreateCalibrationSessionAsync(ActiveCycle, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreateCalibrationSessionRequest("X"), default)).StatusCode.Should().Be(403);
        (await phase3.CreateCalibrationSessionAsync(Guid.NewGuid(), AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreateCalibrationSessionRequest("X"), default)).StatusCode.Should().Be(404);
        (await phase3.CreateCalibrationSessionAsync(ActiveCycle, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreateCalibrationSessionRequest(""), default)).StatusCode.Should().Be(400);


        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = EmpId,
            GoalPlanId = Guid.NewGuid(),
            Status = AppraisalReviewStatus.Calibrated
        });
        await db.SaveChangesAsync();
        ServiceResult<CompensationRecommendationDto> rec = await phase3.RecommendCompensationAsync(
            ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), new CompensationRecommendationRequest(5m, false, "Good"), default);
        (await phase3.DecideCompensationAsync(ActiveCycle, rec.Data!.Id, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), "manager",
            new CompensationDecisionRequest("Reject", "Hold"), default)).Success.Should().BeTrue();
        (await phase3.DecideCompensationAsync(ActiveCycle, rec.Data.Id, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), "manager",
            new CompensationDecisionRequest("Approve", "Retry"), default)).StatusCode.Should().Be(409);

        // PipService AddCheckIn & Complete guards
        var pip = new PipService(db, org, new NoopBus());
        ServiceResult<PipPlanDto> plan = await pip.CreateAsync(
            ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), new CreatePipRequest("G", "S", PipSteps.Of("1", "2", "3")), default);
        (await pip.AddCheckInAsync(ActiveCycle, Guid.NewGuid(), L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipCheckInRequest(null, "Check"), default)).StatusCode.Should().Be(404);
        (await pip.AddCheckInAsync(ActiveCycle, plan.Data!.Id, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee),
            new CreatePipCheckInRequest(null, "Check"), default)).StatusCode.Should().Be(403);
        (await pip.AddCheckInAsync(ActiveCycle, plan.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipCheckInRequest(null, "Too early"), default)).StatusCode.Should().Be(409);
        (await pip.CompleteAsync(ActiveCycle, Guid.NewGuid(), L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new PipDecisionRequest("Done"), default)).StatusCode.Should().Be(404);
        (await pip.CompleteAsync(ActiveCycle, plan.Data.Id, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipDecisionRequest("Done"), default)).StatusCode.Should().Be(403);
        (await pip.CompleteAsync(ActiveCycle, plan.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new PipDecisionRequest("Not active yet"), default)).StatusCode.Should().Be(409);
        await pip.CosignAsync(ActiveCycle, plan.Data.Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), default);
        await pip.AcknowledgeAsync(ActiveCycle, plan.Data.Id, EmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Ack"), default);
        (await pip.AddCheckInAsync(ActiveCycle, plan.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CreatePipCheckInRequest(null, ""), default)).StatusCode.Should().Be(400);
        (await pip.CompleteAsync(ActiveCycle, plan.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new PipDecisionRequest(""), default)).StatusCode.Should().Be(409);
        foreach (PipMilestoneDto m in plan.Data.Milestones)
        {
            await pip.UpdateMilestoneAsync(ActiveCycle, plan.Data.Id, m.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
                new UpdatePipMilestoneRequest("Completed"), default);
        }

        (await pip.CompleteAsync(ActiveCycle, plan.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new PipDecisionRequest(""), default)).StatusCode.Should().Be(400);

        // AppraisalReviewService L1 review auto-completes when employee has no L2ManagerId
        var noL2Plan = new GoalPlan
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = OtherEmpId,
            Status = GoalPlanStatus.Locked,
            Kras = { new Kra { Id = Guid.NewGuid(), Title = "Delivery", Weightage = 100m } }
        };
        db.GoalPlans.Add(noL2Plan);
        await db.SaveChangesAsync();
        var reviews = new AppraisalReviewService(db, org, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "70",
            ["AppraisalScoring:CompetencyWeightPercent"] = "30"
        }).Build(), new NoopBus());
        Guid noL2KraId = noL2Plan.Kras.First().Id;
        await reviews.SaveSelfDraftAsync(ActiveCycle, OtherEmpId, OtherEmpId, AppRoles.Employee, "c2",
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(noL2KraId, "Done", 4)]), default);
        await reviews.SubmitSelfAsync(ActiveCycle, OtherEmpId, OtherEmpId, AppRoles.Employee, "c2", default);
        ServiceResult<AppraisalReviewDto> autoL2 = await reviews.SubmitManagerReviewAsync(
            ActiveCycle, OtherEmpId, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), "c2", ReviewLevel.L1,
            new SubmitManagerReviewRequest([new ManagerKraRatingInput(noL2KraId, 4, null)], [], null, null, null), default);
        autoL2.Success.Should().BeTrue();
        autoL2.Data!.Status.Should().Be("L2Submitted");

        // Http endpoint ToHttpResult + missing actorId 401 checks
        await using var apiFactory = new AppraisalApiFactory();
        HttpClient client = apiFactory.CreateClient();
        foreach ((HttpMethod method, string path) in new[]
        {
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/goals/me"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/goals/team"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/goals/employee/{EmpId}/timeline"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/reviews/me"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/calibration/sessions"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/compensation"),
            (HttpMethod.Get, $"/api/appraisals/cycles/{ActiveCycle}/pip/employee/{EmpId}")
        })
        {
            var req = new HttpRequestMessage(method, path);
            req.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
            (await client.SendAsync(req)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        }

        var notFoundCycleReq = new HttpRequestMessage(HttpMethod.Put, $"/api/appraisals/cycles/{Guid.NewGuid()}/goals/me");
        notFoundCycleReq.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        notFoundCycleReq.Headers.Add(InternalHeaders.UserId, FakeOrgClient.EmpId.ToString());
        notFoundCycleReq.Headers.Add(InternalHeaders.UserRoles, AppRoles.Employee);
        notFoundCycleReq.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Employee).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        notFoundCycleReq.Content = JsonContent.Create(SingleKraRequest());
        (await client.SendAsync(notFoundCycleReq)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Cover ToHttpResult 400 / 403 / 409 status branches + Production default secret rejection
        var badReq = new HttpRequestMessage(HttpMethod.Put, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/me");
        badReq.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        badReq.Headers.Add(InternalHeaders.UserId, FakeOrgClient.EmpId.ToString());
        badReq.Headers.Add(InternalHeaders.UserRoles, AppRoles.Employee);
        badReq.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Employee).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        badReq.Content = JsonContent.Create(new SaveGoalPlanRequest([]));
        (await client.SendAsync(badReq)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var forbiddenReq = new HttpRequestMessage(HttpMethod.Post, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/reviews/employee/{FakeOrgClient.EmpId}/calibrate");
        forbiddenReq.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        forbiddenReq.Headers.Add(InternalHeaders.UserId, FakeOrgClient.EmpId.ToString());
        forbiddenReq.Headers.Add(InternalHeaders.UserRoles, AppRoles.Employee);
        forbiddenReq.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Employee).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        (await client.SendAsync(forbiddenReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var conflictReq = new HttpRequestMessage(HttpMethod.Post, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/employee/{FakeOrgClient.EmpId}/lock");
        conflictReq.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        conflictReq.Headers.Add(InternalHeaders.UserId, FakeOrgClient.HrId.ToString());
        conflictReq.Headers.Add(InternalHeaders.UserRoles, AppRoles.Admin);
        conflictReq.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Admin).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        (await client.SendAsync(conflictReq)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        await using WebApplicationFactory<Program> defaultSecretProd = apiFactory.WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("InternalGateway:Secret", "dev-gateway-secret-change-in-prod");
        });
        Action defaultSecretAct = () => defaultSecretProd.CreateClient();
        defaultSecretAct.Should().Throw<InvalidOperationException>().WithMessage("*32 characters*");
    }

    [Fact]
    public async Task RemainingNullUserAndPhase3AndReviewEdgeBranchesWorkCorrectly()
    {
        using AppraisalDbContext db = CreateDb();
        var org = new BranchOrg();
        string validCid = Guid.NewGuid().ToString();

        // Null-user notification fallback + valid Guid correlationId across GoalAppService
        var goals = new GoalAppService(db, org, new NoopBus(), NullLogger<GoalAppService>.Instance);
        (await goals.SaveDraftAsync(ActiveCycle, MissingUserId, AppRoles.Employee, validCid, SingleKraRequest(), default))
            .Success.Should().BeTrue();
        (await goals.SubmitAsync(ActiveCycle, MissingUserId, AppRoles.Employee, validCid, default))
            .Success.Should().BeTrue();
        (await goals.ReviewAsync(ActiveCycle, MissingUserId, L1Id, "L1", PermissionCatalog.Defaults(AppRoles.Manager), validCid,
            new ReviewGoalPlanRequest("Approved", "Ok"), default)).Success.Should().BeTrue();

        // Phase3 extra branches
        IConfiguration cfg = new ConfigurationBuilder().AddInMemoryCollection([]).Build();
        var phase3 = new Phase3Service(db, org, cfg, new NoopBus());



        ServiceResult<Guid> sess = await phase3.CreateCalibrationSessionAsync(
            ActiveCycle, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), new CreateCalibrationSessionRequest("Calibrate"), default);
        (await phase3.AdjustCalibrationAsync(ActiveCycle, sess.Data, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), validCid,
            new CalibrationAdjustmentRequest(2, "First"), default)).Success.Should().BeTrue();
        (await phase3.AdjustCalibrationAsync(ActiveCycle, sess.Data, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), validCid,
            new CalibrationAdjustmentRequest(3, "Second override"), default)).Success.Should().BeTrue();
        (await phase3.AdjustCalibrationAsync(ActiveCycle, sess.Data, EmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), validCid,
            new CalibrationAdjustmentRequest(3, new string('r', 1005)), default)).StatusCode.Should().Be(400);

        db.AppraisalReviews.Add(new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = EmpId,
            GoalPlanId = Guid.NewGuid(),
            Status = AppraisalReviewStatus.Calibrated
        });
        await db.SaveChangesAsync();

        (await phase3.RecommendCompensationAsync(ActiveCycle, EmpId, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee),
            new CompensationRecommendationRequest(5m, false, "R"), default)).StatusCode.Should().Be(403);
        (await phase3.RecommendCompensationAsync(ActiveCycle, EmpId, L2Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CompensationRecommendationRequest(5m, false, "Not L1"), default)).StatusCode.Should().Be(403);
        (await phase3.RecommendCompensationAsync(Guid.NewGuid(), EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CompensationRecommendationRequest(5m, false, "R"), default)).StatusCode.Should().Be(409);
        (await phase3.RecommendCompensationAsync(ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager),
            new CompensationRecommendationRequest(5m, false, ""), default)).StatusCode.Should().Be(400);

        ServiceResult<CompensationRecommendationDto> comp = await phase3.RecommendCompensationAsync(
            ActiveCycle, EmpId, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), new CompensationRecommendationRequest(7m, false, "Strong"), default);
        (await phase3.DecideCompensationAsync(ActiveCycle, comp.Data!.Id, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), "manager",
            new CompensationDecisionRequest("Approve", "L2 approved"), default)).Success.Should().BeTrue();
        (await phase3.DecideCompensationAsync(ActiveCycle, comp.Data.Id, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), "admin",
            new CompensationDecisionRequest("Approve", "Non admin"), default)).StatusCode.Should().Be(403);
        (await phase3.DecideCompensationAsync(ActiveCycle, comp.Data.Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), "admin",
            new CompensationDecisionRequest("Reject", "Admin rejected"), default)).Success.Should().BeTrue();

        (await phase3.GetCycleCompensationAsync(Guid.NewGuid(), EmpId, PermissionCatalog.Defaults(AppRoles.Admin), default)).StatusCode.Should().Be(404);
        (await phase3.GetCycleCompensationAsync(ActiveCycle, Peer1Id, PermissionCatalog.Defaults(AppRoles.Pending), default)).StatusCode.Should().Be(403);
        (await phase3.GetCycleCompensationAsync(ActiveCycle, Peer1Id, PermissionCatalog.Defaults(AppRoles.Employee), default)).Success.Should().BeTrue();
        (await phase3.GetCycleCompensationAsync(ActiveCycle, L1Id, PermissionCatalog.Defaults(AppRoles.Manager), default)).Success.Should().BeTrue();
        (await phase3.GetCompensationAsync(ActiveCycle, EmpId, EmpId, PermissionCatalog.Defaults(AppRoles.Pending), default)).StatusCode.Should().Be(403);
        (await phase3.GetCompensationAsync(ActiveCycle, EmpId, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(404);
        (await phase3.GetCompensationAsync(ActiveCycle, Peer1Id, EmpId, PermissionCatalog.Defaults(AppRoles.Employee), default)).StatusCode.Should().Be(403);
        (await phase3.GetCompensationAsync(ActiveCycle, OtherEmpId, L2Id, PermissionCatalog.Defaults(AppRoles.Manager), default)).StatusCode.Should().Be(404);

        // AppraisalReviewService SubmitSelfAsync missing user / KRA / competency mismatch
        var reviews = new AppraisalReviewService(db, org, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "70",
            ["AppraisalScoring:CompetencyWeightPercent"] = "30"
        }).Build(), new NoopBus());

        var badSelfReview = new AppraisalReview
        {
            Id = Guid.NewGuid(),
            CycleId = ActiveCycle,
            EmployeeId = MissingUserId,
            GoalPlanId = db.GoalPlans.First(g => g.EmployeeId == MissingUserId).Id,
            Status = AppraisalReviewStatus.SelfDraft
        };
        db.AppraisalReviews.Add(badSelfReview);
        await db.SaveChangesAsync();
        (await reviews.SubmitSelfAsync(ActiveCycle, MissingUserId, MissingUserId, AppRoles.Employee, validCid, default))
            .StatusCode.Should().Be(400);

        badSelfReview.GoalSelfRatings.Add(new GoalSelfRating
        {
            Id = Guid.NewGuid(),
            AppraisalReviewId = badSelfReview.Id,
            KraId = db.GoalPlans.First(g => g.EmployeeId == MissingUserId).Kras.First().Id,
            AchievementSummary = "Done",
            Score = 4
        });
        await db.SaveChangesAsync();
        (await reviews.SubmitSelfAsync(ActiveCycle, MissingUserId, MissingUserId, AppRoles.Employee, validCid, default))
            .StatusCode.Should().Be(404);

        // SaveSelfDraft null plan -> 409; null employee on locked plan -> 404; SaveDraft null descriptions
        using AppraisalDbContext freshDb = CreateDb();
        var freshGoals = new GoalAppService(freshDb, org, new NoopBus(), NullLogger<GoalAppService>.Instance);
        var freshReviews = new AppraisalReviewService(freshDb, org, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AppraisalScoring:KraWeightPercent"] = "70",
            ["AppraisalScoring:CompetencyWeightPercent"] = "30"
        }).Build(), new NoopBus());
        (await freshReviews.SaveSelfDraftAsync(ActiveCycle, L1Id, L1Id, AppRoles.Employee, validCid,
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(Guid.NewGuid(), "None", 3)]), default)).StatusCode.Should().Be(409);
        (await freshGoals.SaveDraftAsync(ActiveCycle, MissingUserId, AppRoles.Employee, validCid,
            new SaveGoalPlanRequest([new KraInput("Title", null!, 100m, [new KpiInput("M", "10", "%", null!)])]), default)).Success.Should().BeTrue();
        await freshGoals.SubmitAsync(ActiveCycle, MissingUserId, AppRoles.Employee, validCid, default);
        await freshGoals.ReviewAsync(ActiveCycle, MissingUserId, L1Id, "L1", PermissionCatalog.Defaults(AppRoles.Manager), validCid,
            new ReviewGoalPlanRequest("Approved", "Ok"), default);
        await freshGoals.LockAsync(ActiveCycle, MissingUserId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), validCid, default);
        Guid missingKraId = freshDb.GoalPlans.First(g => g.EmployeeId == MissingUserId).Kras.First().Id;
        (await freshReviews.SaveSelfDraftAsync(ActiveCycle, MissingUserId, MissingUserId, AppRoles.Employee, validCid,
            new SaveSelfAppraisalRequest([new GoalSelfRatingInput(missingKraId, "Done", 4)]), default)).StatusCode.Should().Be(404);

        // PipService SavePlanAsync null-email notification fallback + missing user 404 + Milestone InProgress -> Completed
        var pip = new PipService(freshDb, org, new NoopBus());
        (await pip.CreateAsync(ActiveCycle, MissingUserId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new CreatePipRequest("G", "S", PipSteps.Of("1", "2", "3")), default)).StatusCode.Should().Be(404);
        ServiceResult<PipPlanDto> noEmailPip = await pip.CreateAsync(
            ActiveCycle, NoEmailEmpId, AdminId, PermissionCatalog.Defaults(AppRoles.Admin), new CreatePipRequest("G", "S", PipSteps.Of("1", "2", "3")), default);
        (await pip.AcknowledgeAsync(ActiveCycle, noEmailPip.Data!.Id, NoEmailEmpId, PermissionCatalog.Defaults(AppRoles.Employee),
            new PipAcknowledgementRequest("Ack"), default)).Success.Should().BeTrue();
        (await pip.UpdateMilestoneAsync(ActiveCycle, noEmailPip.Data.Id, noEmailPip.Data.Milestones[0].Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new UpdatePipMilestoneRequest("Completed", null), default)).Success.Should().BeTrue();
        (await pip.UpdateMilestoneAsync(ActiveCycle, noEmailPip.Data.Id, noEmailPip.Data.Milestones[0].Id, AdminId, PermissionCatalog.Defaults(AppRoles.Admin),
            new UpdatePipMilestoneRequest("Completed", null), default)).Success.Should().BeTrue();

        // Production valid 32-char secret startup + HTTP 409 Conflict branch on ToHttpResult
        using var baseFactory = new AppraisalApiFactory();
        await using WebApplicationFactory<Program> validProd = baseFactory.WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("InternalGateway:Secret", "strong-production-secret-at-least-32-chars!");
            b.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["InternalGateway:Secret"] = "strong-production-secret-at-least-32-chars!"
            }));
        });
        HttpClient prodClient = validProd.CreateClient();
        (await prodClient.GetAsync("/health")).StatusCode.Should().Be(HttpStatusCode.OK);

        var submitNoDraft = new HttpRequestMessage(HttpMethod.Post, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/me/submit");
        submitNoDraft.Headers.Add(InternalHeaders.GatewaySecret, "strong-production-secret-at-least-32-chars!");
        submitNoDraft.Headers.Add(InternalHeaders.UserId, FakeOrgClient.EmpId.ToString());
        submitNoDraft.Headers.Add(InternalHeaders.UserRoles, AppRoles.Employee);
        submitNoDraft.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Employee).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        (await prodClient.SendAsync(submitNoDraft)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var draftReq = new HttpRequestMessage(HttpMethod.Put, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/me");
        draftReq.Headers.Add(InternalHeaders.GatewaySecret, "strong-production-secret-at-least-32-chars!");
        draftReq.Headers.Add(InternalHeaders.UserId, FakeOrgClient.EmpId.ToString());
        draftReq.Headers.Add(InternalHeaders.UserRoles, AppRoles.Employee);
        draftReq.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Employee).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        draftReq.Content = JsonContent.Create(SingleKraRequest());
        await prodClient.SendAsync(draftReq);
        var lockDraft = new HttpRequestMessage(HttpMethod.Post, $"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/employee/{FakeOrgClient.EmpId}/lock");
        lockDraft.Headers.Add(InternalHeaders.GatewaySecret, "strong-production-secret-at-least-32-chars!");
        lockDraft.Headers.Add(InternalHeaders.UserId, FakeOrgClient.HrId.ToString());
        lockDraft.Headers.Add(InternalHeaders.UserRoles, AppRoles.Admin);
        lockDraft.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (AppRoles.Admin).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        (await prodClient.SendAsync(lockDraft)).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    private sealed class JsonStubHandler(HttpStatusCode code, string json) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(code) { Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json") });
    }

    private sealed class RouterStubHandler(Func<HttpRequestMessage, HttpResponseMessage> fn) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(fn(request));
    }

    internal sealed class NoopBus : IPublishEndpoint
    {
        public ConnectHandle ConnectPublishObserver(IPublishObserver observer) => throw new NotImplementedException();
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

    private sealed class BranchOrg : IOrgClient
    {
        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) =>
            Task.FromResult<OrgUserDto?>(userId == EmpId
                ? new OrgUserDto(EmpId, "EMP-1", "Emp", "emp@example.com", "SWE", DeptId, "Eng", L1Id, "L1", "l1@example.com", L2Id, "L2", AppRoles.Employee)
                : userId == OtherEmpId
                    ? new OrgUserDto(OtherEmpId, "EMP-2", "Other", "other@example.com", "SWE", DeptId, "Eng", Guid.NewGuid(), "Mgr", "m@example.com", null, null, AppRoles.Employee)
                    : userId == Peer1Id
                        ? new OrgUserDto(Peer1Id, "EMP-3", "Peer", "peer@example.com", "SWE", DeptId, "Eng", L1Id, "L1", "l1@example.com", null, null, AppRoles.Employee)
                        : userId == L1Id
                            ? new OrgUserDto(L1Id, "MGR-1", "L1", "l1@example.com", "Mgr", DeptId, "Eng", L2Id, "L2", "l2@example.com", null, null, AppRoles.Manager)
                            : userId == L2Id
                                ? new OrgUserDto(L2Id, "MGR-2", "L2", "l2@example.com", "Dir", DeptId, "Eng", null, null, null, null, null, AppRoles.Manager)
                                : userId == AdminId
                                    ? new OrgUserDto(AdminId, "ADM-1", "Admin", "admin@example.com", "HR", DeptId, "HR", null, null, null, null, null, AppRoles.Admin)
                                    : userId == NoEmailEmpId
                                        ? new OrgUserDto(NoEmailEmpId, "EMP-4", "NoEmail", "", "SWE", DeptId, "Eng", null, null, null, null, null, AppRoles.Employee)
                                        : null);

        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult<OrgCycleDto?>(cycleId == ActiveCycle
                ? new OrgCycleDto(ActiveCycle, "Active Cycle", "FY26", "Active", 1, 8)
                : cycleId == DraftCycle
                    ? new OrgCycleDto(DraftCycle, "Draft Cycle", "FY26", "Draft", 1, 8)
                    : null);

        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
            Task.FromResult<OrgDepartmentDto?>(departmentId == DeptId
                ? new OrgDepartmentDto(DeptId, "Engineering", "ENG")
                : null);

        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            Task.FromResult(
                (employeeId == EmpId || employeeId == MissingUserId) && managerId == L1Id
                    ? new CanManageDto(true, "L1")
                    : managerId == L2Id && (employeeId == EmpId || employeeId == OtherEmpId)
                        ? new CanManageDto(true, employeeId == OtherEmpId ? "L1" : "L2")
                        : new CanManageDto(false, "None"));

        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default)
        {
            var emp = new OrgUserDto(EmpId, "EMP-1", "Emp", "emp@example.com", "SWE", DeptId, "Eng", L1Id, "L1", "l1@example.com", L2Id, "L2", AppRoles.Employee);
            var skip = new OrgUserDto(OtherEmpId, "EMP-2", "Other", "other@example.com", "SWE", DeptId, "Eng", Guid.NewGuid(), "SubMgr", "sm@example.com", null, null, AppRoles.Employee);
            return Task.FromResult<List<OrgUserDto>>(includeAllForAdmin || actorId == L1Id || actorId == L2Id ? [emp, skip] : []);
        }
    }
}
