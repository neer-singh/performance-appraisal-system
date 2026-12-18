using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AppraisalService.Tests;

public class AppraisalPhase2To4IntegrationTests(AppraisalApiFactory factory) : IClassFixture<AppraisalApiFactory>
{
    private const string GatewaySecret = "test-secret";

    private sealed class Phase2To4OrgClient : IOrgClient
    {
        private readonly FakeOrgClient _inner = new();

        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) => _inner.GetUserAsync(userId, ct);
        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) => _inner.GetCycleAsync(cycleId, ct);
        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) => _inner.GetDepartmentAsync(departmentId, ct);
        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            _inner.CanManageAsync(managerId, employeeId, cycleId, ct);

        public async Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForHr, CancellationToken ct = default)
        {
            if (actorId == FakeOrgClient.L1Id || includeAllForHr)
            {
                OrgUserDto? emp = await _inner.GetUserAsync(FakeOrgClient.EmpId, ct);
                return emp is null ? [] : [emp];
            }

            return [];
        }
    }

    private static HttpRequestMessage WithActor(HttpMethod method, string url, Guid actorId, string role)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add(InternalHeaders.GatewaySecret, GatewaySecret);
        req.Headers.Add(InternalHeaders.UserId, actorId.ToString());
        req.Headers.Add(InternalHeaders.UserRoles, role);
        req.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (role).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        req.Headers.Add(InternalHeaders.CorrelationId, "phase2-4-it");
        return req;
    }

    [Fact]
    public async Task AppraisalHttpEndpointsCoverGoalsReviewsFeedbackCalibrationCompAndPip()
    {
        await using WebApplicationFactory<Program> webFactory = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            s.RemoveAll<IOrgClient>();
            s.AddSingleton<IOrgClient, Phase2To4OrgClient>();
        }));
        HttpClient client = webFactory.CreateClient();
        Guid cycleId = FakeOrgClient.CycleId;
        Guid empId = FakeOrgClient.EmpId;
        Guid l1Id = FakeOrgClient.L1Id;
        Guid hrId = FakeOrgClient.HrId;

        // Seed approved goal plan
        HttpRequestMessage saveGoals = WithActor(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/goals/me", empId, AppRoles.Employee);
        saveGoals.Content = JsonContent.Create(new SaveGoalPlanRequest([
            new KraInput("Architecture", "Platform reliability", 100m, [new KpiInput("Uptime", "99.9", "%", "Telemetry")])
        ]));
        (await client.SendAsync(saveGoals)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/me/submit", empId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        HttpRequestMessage approveGoals = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{empId}/review", l1Id, AppRoles.Manager);
        approveGoals.Content = JsonContent.Create(new ReviewGoalPlanRequest("Approved", "Ready"));
        (await client.SendAsync(approveGoals)).StatusCode.Should().Be(HttpStatusCode.OK);

        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/employee/{empId}/timeline", empId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/goals/employee/{empId}/lock", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // Competency framework + self-review
        HttpRequestMessage createFw = WithActor(HttpMethod.Post, "/api/appraisals/competency-frameworks", hrId, AppRoles.Admin);
        createFw.Content = JsonContent.Create(new SaveCompetencyFrameworkRequest(
            "Core Competencies", null, null, true, [
                new CompetencyItemInput("Ownership", "Owns outcomes", "1: Low; 5: High", 1),
                new CompetencyItemInput("Execution", "Delivers reliably", "1: Low; 5: High", 2),
                new CompetencyItemInput("Quality", "High code quality", "1: Low; 5: High", 3),
                new CompetencyItemInput("Teamwork", "Collaborates", "1: Low; 5: High", 4),
            ]));
        HttpResponseMessage fwResp = await client.SendAsync(createFw);
        fwResp.StatusCode.Should().Be(HttpStatusCode.OK);
        HttpResponseMessage allFwResp = await client.SendAsync(WithActor(HttpMethod.Get, "/api/appraisals/competency-frameworks", empId, AppRoles.Employee));
        allFwResp.StatusCode.Should().Be(HttpStatusCode.OK);
        List<CompetencyFrameworkDto> frameworks = (await allFwResp.Content.ReadFromJsonAsync<List<CompetencyFrameworkDto>>())!;
        List<Guid> compItemIds = [.. frameworks.SelectMany(f => f.Items).Select(i => i.Id).Distinct()];

        GoalPlanDto? myGoals = await (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/goals/me", empId, AppRoles.Employee)))
            .Content.ReadFromJsonAsync<GoalPlanDto>();
        Guid kraId = myGoals!.Kras[0].Id;

        HttpResponseMessage myReviewResp = await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/reviews/me", empId, AppRoles.Employee));
        myReviewResp.StatusCode.Should().Be(HttpStatusCode.OK);

        HttpRequestMessage saveSelf = WithActor(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/reviews/me/self", empId, AppRoles.Employee);
        saveSelf.Content = JsonContent.Create(new SaveSelfAppraisalRequest(
            [new GoalSelfRatingInput(kraId, "Delivered SLO", "PR-1", 4, [.. myGoals.Kras[0].Kpis.Select(k => new KpiActualInput(k.Id, "99.95"))])],
            [.. compItemIds.Select(id => new CompetencyRatingInput(id, 4, "Consistent"))]));
        HttpResponseMessage saveSelfResp = await client.SendAsync(saveSelf);
        saveSelfResp.StatusCode.Should().Be(HttpStatusCode.OK, await saveSelfResp.Content.ReadAsStringAsync());
        (await client.SendAsync(WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/reviews/me/self/submit", empId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // L1 review + calibrate
        HttpRequestMessage l1Review = WithActor(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/reviews/employee/{empId}/l1", l1Id, AppRoles.Manager);
        l1Review.Content = JsonContent.Create(new SubmitManagerReviewRequest(
            [new ManagerKraRatingInput(kraId, 4, "Good")],
            [.. compItemIds.Select(id => new CompetencyRatingInput(id, 4, "Solid"))],
            "Strong delivery", "Mentorship", null));
        (await client.SendAsync(l1Review)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/reviews/employee/{empId}/calibrate", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // 360 Feedback endpoints: the manager asks, the provider answers, the employee sees no results.
        string feedback = $"/api/appraisals/cycles/{cycleId}/feedback";
        HttpRequestMessage ask = WithActor(HttpMethod.Post, $"{feedback}/employee/{empId}/requests", l1Id, AppRoles.Manager);
        ask.Content = JsonContent.Create(new CreateFeedbackRequest([FakeOrgClient.RedactedEmpId], "Delivery"));
        HttpResponseMessage asked = await client.SendAsync(ask);
        asked.StatusCode.Should().Be(HttpStatusCode.OK, await asked.Content.ReadAsStringAsync());
        Guid requestId = (await asked.Content.ReadFromJsonAsync<List<FeedbackResultDto>>())![0].Id;
        (await client.SendAsync(WithActor(HttpMethod.Get, $"{feedback}/me/requests", FakeOrgClient.RedactedEmpId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        HttpRequestMessage answer = WithActor(HttpMethod.Post, $"{feedback}/requests/{requestId}/response", FakeOrgClient.RedactedEmpId, AppRoles.Employee);
        answer.Content = JsonContent.Create(new SubmitFeedbackRequest(4, "Reliable"));
        (await client.SendAsync(answer)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Get, $"{feedback}/employee/{empId}/requests", empId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Calibration session + listing + adjustment + audit
        HttpRequestMessage createSess = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/calibration/sessions", hrId, AppRoles.Admin);
        createSess.Content = JsonContent.Create(new CreateCalibrationSessionRequest("Annual Calibration"));
        HttpResponseMessage sessResp = await client.SendAsync(createSess);
        sessResp.StatusCode.Should().Be(HttpStatusCode.OK);
        Guid sessionId = await sessResp.Content.ReadFromJsonAsync<Guid>();

        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/calibration/sessions", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        HttpRequestMessage adjReq = WithActor(HttpMethod.Put, $"/api/appraisals/cycles/{cycleId}/calibration/sessions/{sessionId}/employees/{empId}", hrId, AppRoles.Admin);
        adjReq.Content = JsonContent.Create(new CalibrationAdjustmentRequest(3, 2, "Confirmed"));
        (await client.SendAsync(adjReq)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/calibration/sessions/{sessionId}", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/calibration/sessions/{sessionId}/employees/{empId}/audit", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // Compensation endpoints
        HttpRequestMessage recComp = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/compensation/employee/{empId}", l1Id, AppRoles.Manager);
        recComp.Content = JsonContent.Create(new CompensationRecommendationRequest(8m, false, "Strong cycle"));
        HttpResponseMessage recResp = await client.SendAsync(recComp);
        recResp.StatusCode.Should().Be(HttpStatusCode.OK);
        Guid recommendationId = (await recResp.Content.ReadFromJsonAsync<CompensationRecommendationDto>())!.Id;
        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/compensation", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // PIP endpoints
        HttpRequestMessage createPip = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/pip/employee/{empId}", l1Id, AppRoles.Manager);
        createPip.Content = JsonContent.Create(new CreatePipRequest("Goal", "Criteria", "D30", "D60", "D90"));
        HttpResponseMessage pipResp = await client.SendAsync(createPip);
        pipResp.StatusCode.Should().Be(HttpStatusCode.OK);
        PipPlanDto? pip = await pipResp.Content.ReadFromJsonAsync<PipPlanDto>();

        (await client.SendAsync(WithActor(HttpMethod.Get, $"/api/appraisals/cycles/{cycleId}/pip/employee/{empId}", empId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/pip/{pip!.Id}/hr-cosign", hrId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        HttpRequestMessage ackPip = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/pip/{pip.Id}/acknowledge", empId, AppRoles.Employee);
        ackPip.Content = JsonContent.Create(new PipAcknowledgementRequest("Acknowledged"));
        (await client.SendAsync(ackPip)).StatusCode.Should().Be(HttpStatusCode.OK);

        HttpRequestMessage checkIn = WithActor(HttpMethod.Post, $"/api/appraisals/cycles/{cycleId}/pip/{pip.Id}/checkins", l1Id, AppRoles.Manager);
        checkIn.Content = JsonContent.Create(new CreatePipCheckInRequest(null, "Check-in 1"));
        (await client.SendAsync(checkIn)).StatusCode.Should().Be(HttpStatusCode.OK);

        // Admin is superuser everywhere except on their own record.
        async Task RefusesOnOwnRecord(HttpMethod method, string path, object? body = null)
        {
            HttpRequestMessage req = WithActor(method, $"/api/appraisals/cycles/{cycleId}/{path}", empId, AppRoles.Admin);
            req.Content = body is null ? null : JsonContent.Create(body, body.GetType());
            (await client.SendAsync(req)).StatusCode.Should().Be(HttpStatusCode.Forbidden, path);
        }

        await RefusesOnOwnRecord(HttpMethod.Post, $"goals/employee/{empId}/unlock", new UnlockGoalPlanRequest("Own goals"));
        await RefusesOnOwnRecord(HttpMethod.Put, $"calibration/sessions/{sessionId}/employees/{empId}", new CalibrationAdjustmentRequest(3, 3, "Own"));
        await RefusesOnOwnRecord(HttpMethod.Post, $"compensation/employee/{empId}", new CompensationRecommendationRequest(5m, false, "Own"));
        await RefusesOnOwnRecord(HttpMethod.Post, $"compensation/{recommendationId}/admin-approval", new CompensationDecisionRequest("Approve", "Own"));
        await RefusesOnOwnRecord(HttpMethod.Post, $"pip/employee/{empId}", new CreatePipRequest("Goal", "Criteria", "D30", "D60", "D90"));
        await RefusesOnOwnRecord(HttpMethod.Get, $"feedback/employee/{empId}/requests");
    }
}
