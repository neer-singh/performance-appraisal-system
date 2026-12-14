using System.Net;
using System.Net.Http.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Events;
using Contracts.Security;

using FluentAssertions;

using MassTransit;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AppraisalService.Tests;

public class FakeOrgClient : IOrgClient
{
    public static readonly Guid CycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");
    public static readonly Guid ClosedCycleId = Guid.NewGuid();
    public static readonly Guid EmpId = Guid.Parse("99999999-9999-9999-9999-999999999901");
    public static readonly Guid RedactedEmpId = Guid.Parse("99999999-9999-9999-9999-999999999906");
    public static readonly Guid OtherEmpId = Guid.Parse("99999999-9999-9999-9999-999999999902");
    public static readonly Guid L1Id = Guid.Parse("99999999-9999-9999-9999-999999999903");
    public static readonly Guid UnrelatedL1Id = Guid.Parse("99999999-9999-9999-9999-999999999904");
    public static readonly Guid HrId = Guid.Parse("99999999-9999-9999-9999-999999999905");

    public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default)
    {
        if (userId == EmpId || userId == RedactedEmpId)
        {
            return Task.FromResult<OrgUserDto?>(new OrgUserDto(
                userId, "EMP-T1", "Test Employee", "emp@andortech.com", "SWE",
                Guid.NewGuid(), "Engineering", L1Id, "Test Manager", "mgr@andortech.com", null, null, "Employee"));
        }
        return Task.FromResult<OrgUserDto?>(null);
    }

    public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) =>
        Task.FromResult<OrgCycleDto?>(cycleId == CycleId
            ? new OrgCycleDto(CycleId, "FY 2026-27", "FY 2026-27", "Active", 1, 8)
            : cycleId == ClosedCycleId
                ? new OrgCycleDto(ClosedCycleId, "FY 2025-26", "FY 2025-26", "Closed", 1, 8)
                : null);

    public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) =>
        Task.FromResult<OrgDepartmentDto?>(new OrgDepartmentDto(departmentId, "Engineering", "ENG"));

    public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default)
    {
        if (managerId == L1Id && employeeId == EmpId)
        {
            return Task.FromResult(new CanManageDto(true, "L1"));
        }

        return Task.FromResult(new CanManageDto(false, "None"));
    }

    public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForHr, CancellationToken ct = default) =>
        Task.FromResult(new List<OrgUserDto>());
}

public class RecordingPublishEndpoint : IPublishEndpoint
{
    public List<object> Published { get; } = [];

    public ConnectHandle ConnectPublishObserver(IPublishObserver observer) => throw new NotImplementedException();

    public Task Publish<T>(T message, CancellationToken cancellationToken = default) where T : class
    {
        Published.Add(message);
        return Task.CompletedTask;
    }

    public Task Publish<T>(T message, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class =>
        Publish(message, cancellationToken);

    public Task Publish<T>(T message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class =>
        Publish(message, cancellationToken);

    public Task Publish(object message, CancellationToken cancellationToken = default)
    {
        Published.Add(message);
        return Task.CompletedTask;
    }

    public Task Publish(object message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) =>
        Publish(message, cancellationToken);

    public Task Publish(object message, Type messageType, CancellationToken cancellationToken = default) =>
        Publish(message, cancellationToken);

    public Task Publish(object message, Type messageType, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) =>
        Publish(message, cancellationToken);

    public Task Publish<T>(object values, CancellationToken cancellationToken = default) where T : class =>
        Task.CompletedTask;

    public Task Publish<T>(object values, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class =>
        Task.CompletedTask;

    public Task Publish<T>(object values, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class =>
        Task.CompletedTask;
}

public class AppraisalApiFactory : WebApplicationFactory<Program>
{
    private readonly string _inMemoryDbName = $"appraisal_test_db_{Guid.NewGuid():N}";
    public RecordingPublishEndpoint Bus { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("UseInMemoryDb", "true");
        builder.UseSetting("UseInMemoryBus", "true");
        builder.UseSetting("InMemoryDbName", _inMemoryDbName);
        builder.UseSetting("InternalGateway:Secret", "test-secret");
        builder.ConfigureAppConfiguration((_, cfg) =>
        {
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["UseInMemoryDb"] = "true",
                ["UseInMemoryBus"] = "true",
                ["InMemoryDbName"] = _inMemoryDbName,
                ["InternalGateway:Secret"] = "test-secret"
            });
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IOrgClient>();
            services.AddSingleton<IOrgClient, FakeOrgClient>();

            services.RemoveAll<IPublishEndpoint>();
            services.AddSingleton<IPublishEndpoint>(Bus);
        });
    }
}

public class AppraisalApiIntegrationTests(AppraisalApiFactory factory) : IClassFixture<AppraisalApiFactory>
{
    private const string Secret = "test-secret";

    private static HttpRequestMessage Authed(HttpMethod method, string url, Guid userId, string roles, string name = "User")
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add(InternalHeaders.GatewaySecret, Secret);
        req.Headers.Add(InternalHeaders.UserId, userId.ToString());
        req.Headers.Add(InternalHeaders.UserRoles, roles);
        req.Headers.Add(InternalHeaders.UserName, name);
        return req;
    }

    [Fact]
    public async Task ClosedCycleRefusesWritesEvenFromAdminButAllowsReadsAndGrowthPlans()
    {
        HttpClient client = factory.CreateClient();
        string cycle = $"/api/appraisals/cycles/{FakeOrgClient.ClosedCycleId}";

        async Task<HttpResponseMessage> Send(HttpMethod method, string path, string role = AppRoles.Admin)
        {
            HttpRequestMessage message = Authed(method, cycle + path, FakeOrgClient.HrId, role);
            message.Content = method == HttpMethod.Get ? null : JsonContent.Create(new { });
            return await client.SendAsync(message);
        }

        HttpResponseMessage refused = await Send(HttpMethod.Post, $"/goals/employee/{Guid.NewGuid()}/lock");
        refused.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await refused.Content.ReadAsStringAsync()).Should().Contain("cycle is closed");
        (await (await Send(HttpMethod.Post, $"/pip/{Guid.NewGuid()}/complete")).Content.ReadAsStringAsync())
            .Should().NotContain("cycle is closed");
        (await Send(HttpMethod.Get, "/pending", AppRoles.Manager)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Send(HttpMethod.Get, "/pending")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task FeedbackSentOverviewAndOwnPayAreAvailableToAnySignedInRole()
    {
        HttpClient client = factory.CreateClient();
        string cycle = $"/api/appraisals/cycles/{FakeOrgClient.CycleId}";

        (await client.SendAsync(Authed(HttpMethod.Get, $"{cycle}/feedback/sent", FakeOrgClient.L1Id, AppRoles.Manager)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        // A manager asking for their own pay is told there is nothing approved yet, not refused.
        (await client.SendAsync(Authed(HttpMethod.Get, $"{cycle}/compensation/employee/{FakeOrgClient.L1Id}", FakeOrgClient.L1Id, AppRoles.Manager)))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task RejectsMissingGatewaySecret()
    {
        HttpClient client = factory.CreateClient();
        HttpResponseMessage resp = await client.GetAsync($"/api/appraisals/cycles/{FakeOrgClient.CycleId}/goals/me");
        resp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CompetencyFrameworkEndpoint_RejectsNamesBeyondPersistenceLimit()
    {
        HttpClient client = factory.CreateClient();
        HttpRequestMessage request = Authed(HttpMethod.Post, "/api/appraisals/competency-frameworks",
            FakeOrgClient.HrId, AppRoles.Admin);
        request.Content = JsonContent.Create(new SaveCompetencyFrameworkRequest(
            new string('x', 161), null, null, true,
            [
                new CompetencyItemInput("Ownership", "", "Own outcomes.", 0),
                new CompetencyItemInput("Collaboration", "", "Work together.", 1),
                new CompetencyItemInput("Communication", "", "Communicate clearly.", 2),
                new CompetencyItemInput("Learning", "", "Keep learning.", 3)
            ]));

        HttpResponseMessage response = await client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task EndToEnd_GoalLifecycle_WeightageGuard_Idor_Audit_And_Events()
    {
        HttpClient client = factory.CreateClient();
        Guid cycleId = FakeOrgClient.CycleId;

        // 1. Save 80% draft -> succeeds
        HttpRequestMessage draftReq = Authed(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/goals/me", FakeOrgClient.EmpId, AppRoles.Employee);
        draftReq.Content = JsonContent.Create(new SaveGoalPlanRequest([
            new KraInput("API Reliability", "Uptime SLA", 80.00m, [new KpiInput("Uptime", "99.95", "%", "Monitor")])
        ]));
        HttpResponseMessage draftResp = await client.SendAsync(draftReq);
        draftResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Submit at 80% -> 400 Bad Request
        HttpRequestMessage badSubmit = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/me/submit", FakeOrgClient.EmpId, AppRoles.Employee);
        HttpResponseMessage badSubmitResp = await client.SendAsync(badSubmit);
        badSubmitResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 3. Save 100% and submit -> succeeds + emits GoalSubmittedEvent
        HttpRequestMessage fullReq = Authed(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/goals/me", FakeOrgClient.EmpId, AppRoles.Employee);
        fullReq.Content = JsonContent.Create(new SaveGoalPlanRequest([
            new KraInput("API Reliability", "Uptime SLA", 60.00m, [new KpiInput("Uptime", "99.95", "%", "Monitor")]),
            new KraInput("Security", "Zero critical vulns", 40.00m, [new KpiInput("Trivy", "0", "issues", "CI")])
        ]));
        (await client.SendAsync(fullReq)).StatusCode.Should().Be(HttpStatusCode.OK);

        HttpRequestMessage submitReq = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/me/submit", FakeOrgClient.EmpId, AppRoles.Employee);
        HttpResponseMessage submitResp = await client.SendAsync(submitReq);
        submitResp.StatusCode.Should().Be(HttpStatusCode.OK);
        GoalPlanDto? submittedDto = await submitResp.Content.ReadFromJsonAsync<GoalPlanDto>();
        submittedDto!.Status.Should().Be("Submitted");
        factory.Bus.Published.Should().ContainItemsAssignableTo<GoalSubmittedEvent>();

        // 4. IDOR Check: Employee cannot view Manager or Team; Unrelated Manager cannot view or review
        HttpRequestMessage empViewMgr = Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.L1Id}", FakeOrgClient.EmpId, AppRoles.Employee);
        (await client.SendAsync(empViewMgr)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage empViewTeam = Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/team", FakeOrgClient.EmpId, AppRoles.Employee);
        (await client.SendAsync(empViewTeam)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage idorView = Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}", FakeOrgClient.UnrelatedL1Id, AppRoles.Manager);
        (await client.SendAsync(idorView)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage idorReview = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}/review", FakeOrgClient.UnrelatedL1Id, AppRoles.Manager);
        idorReview.Content = JsonContent.Create(new ReviewGoalPlanRequest("Approved", "Sneaky"));
        (await client.SendAsync(idorReview)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 5. Self-approval Check: Employee cannot approve own goals even with Manager role
        HttpRequestMessage selfReview = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}/review", FakeOrgClient.EmpId, AppRoles.Manager);
        selfReview.Content = JsonContent.Create(new ReviewGoalPlanRequest("Approved", "Self"));
        (await client.SendAsync(selfReview)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 6. Manager approves -> Approved + GoalReviewedEvent
        HttpRequestMessage approveReq = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}/review", FakeOrgClient.L1Id, AppRoles.Manager, "Kavita");
        approveReq.Content = JsonContent.Create(new ReviewGoalPlanRequest("Approved", "Looks solid"));
        HttpResponseMessage approveResp = await client.SendAsync(approveReq);
        approveResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await approveResp.Content.ReadFromJsonAsync<GoalPlanDto>())!.Status.Should().Be("Approved");

        // 7. Admin Unlocks with mandatory reason -> ChangesRequested + AuditLog + GoalUnlockedEvent
        HttpRequestMessage unlockReq = Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}/unlock", FakeOrgClient.HrId, AppRoles.Admin, "Prangya");
        unlockReq.Content = JsonContent.Create(new UnlockGoalPlanRequest("Team OKR priority shifted mid-quarter"));
        HttpResponseMessage unlockResp = await client.SendAsync(unlockReq);
        unlockResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await unlockResp.Content.ReadFromJsonAsync<GoalPlanDto>())!.Status.Should().Be("ChangesRequested");
        factory.Bus.Published.Should().ContainItemsAssignableTo<GoalUnlockedEvent>();

        // 8. Audit timeline has recorded all actions
        HttpRequestMessage timelineReq = Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/employee/{FakeOrgClient.EmpId}/timeline", FakeOrgClient.EmpId, AppRoles.Employee);
        HttpResponseMessage timelineResp = await client.SendAsync(timelineReq);
        timelineResp.StatusCode.Should().Be(HttpStatusCode.OK);
        List<AuditEventDto>? events = await timelineResp.Content.ReadFromJsonAsync<List<AuditEventDto>>();
        events!.Select(e => e.Action).Should().Contain(["GoalsDraftSaved", "GoalsSubmitted", "GoalsApproved", "GoalsUnlockedByAdmin"]);
    }

    [Fact]
    public async Task L2PrivateNotes_AreNotVisibleToEmployees_AndAreAvailableToHr()
    {
        var cycleId = Guid.NewGuid();
        var employeeId = Guid.NewGuid();
        var goalPlanId = Guid.NewGuid();
        var reviewId = Guid.NewGuid();
        using (IServiceScope scope = factory.Services.CreateScope())
        {
            AppraisalDbContext db = scope.ServiceProvider.GetRequiredService<AppraisalDbContext>();
            db.GoalPlans.Add(new GoalPlan
            {
                Id = goalPlanId,
                CycleId = cycleId,
                EmployeeId = employeeId,
                Status = GoalPlanStatus.Locked
            });
            db.AppraisalReviews.Add(new AppraisalReview
            {
                Id = reviewId,
                CycleId = cycleId,
                EmployeeId = employeeId,
                GoalPlanId = goalPlanId,
                Status = AppraisalReviewStatus.L2Submitted
            });
            db.L2PrivateNotes.Add(new L2PrivateNote
            {
                Id = Guid.NewGuid(),
                AppraisalReviewId = reviewId,
                AuthorId = Guid.NewGuid(),
                Note = "Confidential calibration detail"
            });
            await db.SaveChangesAsync();
        }

        HttpClient client = factory.CreateClient();
        string notesPath = $"/api/appraisals/cycles/{cycleId}/reviews/employee/{employeeId}/l2-private-notes";
        HttpRequestMessage employeeRequest = Authed(HttpMethod.Get, notesPath, employeeId, AppRoles.Employee);
        (await client.SendAsync(employeeRequest)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage hrRequest = Authed(HttpMethod.Get, notesPath, FakeOrgClient.HrId, AppRoles.Admin);
        HttpResponseMessage hrResponse = await client.SendAsync(hrRequest);
        hrResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        List<L2PrivateNoteDto>? notes = await hrResponse.Content.ReadFromJsonAsync<List<L2PrivateNoteDto>>();
        notes.Should().ContainSingle().Which.Note.Should().Be("Confidential calibration detail");
    }

    [Fact]
    public async Task EmployeeSelfReviewRedactsManagerFeedbackUntilCalibrated()
    {
        Guid cycleId = FakeOrgClient.CycleId;
        Guid employeeId = FakeOrgClient.RedactedEmpId;
        var goalPlanId = Guid.NewGuid();
        var kraId = Guid.NewGuid();
        var reviewId = Guid.NewGuid();
        using (IServiceScope scope = factory.Services.CreateScope())
        {
            AppraisalDbContext db = scope.ServiceProvider.GetRequiredService<AppraisalDbContext>();
            var plan = new GoalPlan
            {
                Id = goalPlanId,
                CycleId = cycleId,
                EmployeeId = employeeId,
                Status = GoalPlanStatus.Locked,
                Kras = { new Kra { Id = kraId, Title = "Reliability", Weightage = 100m } }
            };
            db.GoalPlans.Add(plan);
            var review = new AppraisalReview
            {
                Id = reviewId,
                CycleId = cycleId,
                EmployeeId = employeeId,
                GoalPlanId = goalPlanId,
                Status = AppraisalReviewStatus.L2Submitted,
                KraCompositeScore = 4.0m,
                CompetencyCompositeScore = 4.0m,
                CompositeScore = 4.0m,
                L1Strengths = "Uncalibrated L1 strength",
                L2Strengths = "Uncalibrated L2 strength"
            };
            review.ManagerKraRatings.Add(new ManagerKraRating
            {
                Id = Guid.NewGuid(),
                AppraisalReviewId = reviewId,
                KraId = kraId,
                ReviewerId = FakeOrgClient.L1Id,
                Level = ReviewLevel.L1,
                Score = 4
            });
            db.AppraisalReviews.Add(review);
            await db.SaveChangesAsync();
        }

        HttpClient client = factory.CreateClient();
        HttpResponseMessage myReviewResp = await client.SendAsync(Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/reviews/me", employeeId, AppRoles.Employee));
        myReviewResp.StatusCode.Should().Be(HttpStatusCode.OK);
        AppraisalReviewDto? beforeCal = await myReviewResp.Content.ReadFromJsonAsync<AppraisalReviewDto>();
        beforeCal!.CompositeScore.Should().BeNull();
        beforeCal.L1Strengths.Should().BeNull();
        beforeCal.L2Strengths.Should().BeNull();
        beforeCal.ManagerKraRatings.Should().BeEmpty();

        HttpResponseMessage calibrateResp = await client.SendAsync(Authed(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/reviews/employee/{employeeId}/calibrate", FakeOrgClient.HrId, AppRoles.Admin));
        calibrateResp.StatusCode.Should().Be(HttpStatusCode.OK);
        factory.Bus.Published.Should().ContainItemsAssignableTo<AppraisalNotificationEvent>();

        HttpResponseMessage afterResp = await client.SendAsync(Authed(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/reviews/me", employeeId, AppRoles.Employee));
        AppraisalReviewDto? afterCal = await afterResp.Content.ReadFromJsonAsync<AppraisalReviewDto>();
        afterCal!.Status.Should().Be("Calibrated");
        afterCal.CompositeScore.Should().Be(4.0m);
        afterCal.L2Strengths.Should().Be("Uncalibrated L2 strength");
    }
}
