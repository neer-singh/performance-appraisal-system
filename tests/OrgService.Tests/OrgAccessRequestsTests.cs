using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

using OrgService.Contracts;
using OrgService.Data;

namespace OrgService.Tests;

public class OrgAccessRequestsTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private const string Secret = "test-secret";

    private static HttpRequestMessage Request(
        HttpMethod method,
        string url,
        Guid? actorId = null,
        string? role = null,
        string? email = null,
        string? fullName = null)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Add(InternalHeaders.GatewaySecret, Secret);
        if (actorId.HasValue)
        {
            request.Headers.Add(InternalHeaders.UserId, actorId.Value.ToString());
        }
        if (role is not null)
        {
            request.Headers.Add(InternalHeaders.UserRoles, role);
            request.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (role).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        }
        if (email is not null)
        {
            request.Headers.Add(InternalHeaders.UserEmail, email);
        }
        if (fullName is not null)
        {
            request.Headers.Add(InternalHeaders.UserName, fullName);
        }
        return request;
    }

    [Fact]
    public async Task PendingUserCanSubmitDenyResubmitAndBeApprovedIntoActiveEmployee()
    {
        HttpClient client = factory.CreateClient();
        string applicantEmail = $"applicant.{Guid.NewGuid():N}@andortech.com";

        // Unauthenticated requests are rejected
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/access-requests/me")))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        HttpRequestMessage unauthSubmit = Request(HttpMethod.Post, "/api/org/access-requests");
        unauthSubmit.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Need onboarding access"));
        (await client.SendAsync(unauthSubmit)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Initial Pending status check
        HttpResponseMessage initialStatusResp = await client.SendAsync(Request(
            HttpMethod.Get,
            "/api/org/access-requests/me",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma"));
        initialStatusResp.StatusCode.Should().Be(HttpStatusCode.OK);
        MyAccessStatusDto? initialStatus = await initialStatusResp.Content.ReadFromJsonAsync<MyAccessStatusDto>();
        initialStatus!.HasAccess.Should().BeFalse();
        initialStatus.Email.Should().Be(applicantEmail);
        initialStatus.FullName.Should().Be("Rohan Verma");
        initialStatus.Requests.Should().BeEmpty();

        // Submit first request
        HttpRequestMessage submitReq = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma");
        submitReq.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Engineering IC under Kavita"));
        HttpResponseMessage submitResp = await client.SendAsync(submitReq);
        submitResp.StatusCode.Should().Be(HttpStatusCode.Created);
        AccessRequestDto? firstReq = await submitResp.Content.ReadFromJsonAsync<AccessRequestDto>();
        firstReq!.Status.Should().Be("Pending");

        // Duplicate pending request returns 409
        HttpRequestMessage duplicateReq = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma");
        duplicateReq.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Second attempt"));
        (await client.SendAsync(duplicateReq)).StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Non-admin cannot list or review access requests
        (await client.SendAsync(Request(
            HttpMethod.Get,
            "/api/org/admin/access-requests",
            OrgSeedData.MgrSwopnaId,
            AppRoles.Manager))).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage mgrReview = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{firstReq.Id}/review",
            OrgSeedData.MgrSwopnaId,
            AppRoles.Manager);
        mgrReview.Content = JsonContent.Create(new ReviewAccessRequest("Denied", null, null, null, null, null, "Nope"));
        (await client.SendAsync(mgrReview)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Admin lists and denies first request
        List<AccessRequestDto>? adminList = await (await client.SendAsync(Request(
            HttpMethod.Get,
            "/api/org/admin/access-requests",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin))).Content.ReadFromJsonAsync<List<AccessRequestDto>>();
        adminList.Should().Contain(r => r.Id == firstReq.Id);

        HttpRequestMessage denyReq = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{firstReq.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        denyReq.Content = JsonContent.Create(new ReviewAccessRequest(
            "Denied", null, null, null, null, null, "Please include team name."));
        HttpResponseMessage denyResp = await client.SendAsync(denyReq);
        denyResp.StatusCode.Should().Be(HttpStatusCode.OK);
        AccessRequestDto? denied = await denyResp.Content.ReadFromJsonAsync<AccessRequestDto>();
        denied!.Status.Should().Be("Denied");
        denied.DecisionNote.Should().Be("Please include team name.");
        denied.ReviewerName.Should().Be("Prangya Priyadarshini");

        // Re-reviewing already decided request returns 409
        HttpRequestMessage reDenyReq = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{firstReq.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        reDenyReq.Content = JsonContent.Create(new ReviewAccessRequest("Denied", null, null, null, null, null, null));
        (await client.SendAsync(reDenyReq)).StatusCode.Should().Be(HttpStatusCode.Conflict);

        // User submits a second request after denial
        HttpRequestMessage resubmitReq = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma");
        resubmitReq.Content = JsonContent.Create(new CreateAccessRequest(
            AppRoles.Employee,
            "Platform Engineering team under Kavita Rao"));
        HttpResponseMessage resubmitResp = await client.SendAsync(resubmitReq);
        resubmitResp.StatusCode.Should().Be(HttpStatusCode.Created);
        AccessRequestDto? secondReq = await resubmitResp.Content.ReadFromJsonAsync<AccessRequestDto>();

        // Approving an Employee without L1Manager returns 400
        HttpRequestMessage missingMgrApprove = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{secondReq!.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        missingMgrApprove.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Employee, null, "Software Engineer", OrgSeedData.DeptEngId, null, null));
        (await client.SendAsync(missingMgrApprove)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Admin approves with valid department, designation, and L1 manager
        HttpRequestMessage approveReq = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{secondReq.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        approveReq.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved",
            AppRoles.Employee,
            null,
            "Software Engineer",
            OrgSeedData.DeptEngId,
            OrgSeedData.MgrSwopnaId,
            "Welcome to Engineering"));
        HttpResponseMessage approveResp = await client.SendAsync(approveReq);
        approveResp.StatusCode.Should().Be(HttpStatusCode.OK);
        AccessRequestDto? approved = await approveResp.Content.ReadFromJsonAsync<AccessRequestDto>();
        approved!.Status.Should().Be("Approved");
        approved.AssignedRole.Should().Be(AppRoles.Employee);

        // User now resolves as an active employee via internal by-email lookup and access-requests/me
        HttpResponseMessage byEmailResp = await client.SendAsync(Request(
            HttpMethod.Get,
            $"/internal/users/by-email?email={Uri.EscapeDataString(applicantEmail)}"));
        byEmailResp.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement identity = await byEmailResp.Content.ReadFromJsonAsync<JsonElement>();
        identity.GetProperty("email").GetString().Should().Be(applicantEmail);
        identity.GetProperty("role").GetString().Should().Be(AppRoles.Employee);

        MyAccessStatusDto? finalStatus = await (await client.SendAsync(Request(
            HttpMethod.Get,
            "/api/org/access-requests/me",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma"))).Content.ReadFromJsonAsync<MyAccessStatusDto>();
        finalStatus!.HasAccess.Should().BeTrue();
        finalStatus.CurrentRole.Should().Be(AppRoles.Employee);
        finalStatus.Requests.Should().HaveCount(2);

        // Active employee attempting to submit another access request gets 409
        HttpRequestMessage activeSubmit = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: applicantEmail,
            fullName: "Rohan Verma");
        activeSubmit.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Manager, "Promote"));
        (await client.SendAsync(activeSubmit)).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task AccessRequestValidationAndMissingResourcesReturnExpectedStatuses()
    {
        HttpClient client = factory.CreateClient();

        // Invalid role or missing reason fails validation (400)
        HttpRequestMessage badCreate = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: "bad.req@andortech.com",
            fullName: "Bad Req");
        badCreate.Content = JsonContent.Create(new CreateAccessRequest("SuperUser", ""));
        (await client.SendAsync(badCreate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Missing request ID on review returns 404
        HttpRequestMessage missingReview = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{Guid.NewGuid()}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        missingReview.Content = JsonContent.Create(new ReviewAccessRequest("Denied", null, null, null, null, null, null));
        (await client.SendAsync(missingReview)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Submit valid request and check approval validation branches
        string email = $"edge.{Guid.NewGuid():N}@andortech.com";
        HttpRequestMessage createReq = Request(
            HttpMethod.Post,
            "/api/org/access-requests",
            role: AppRoles.Pending,
            email: email);
        createReq.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Manager, "Leading QA squad"));
        AccessRequestDto? created = await (await client.SendAsync(createReq)).Content.ReadFromJsonAsync<AccessRequestDto>();

        // Missing department -> 400
        HttpRequestMessage noDept = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{created!.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        noDept.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Manager, null, "QA Lead", null, null, null));
        (await client.SendAsync(noDept)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Missing designation -> 400
        HttpRequestMessage noDesig = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{created.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        noDesig.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Manager, null, "  ", OrgSeedData.DeptProductId, null, null));
        (await client.SendAsync(noDesig)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Duplicate employee code -> 409
        HttpRequestMessage dupCode = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{created.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        dupCode.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Manager, "EMP-001", "QA Lead", OrgSeedData.DeptProductId, null, null));
        (await client.SendAsync(dupCode)).StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Valid Manager approval with explicit unique employee code succeeds
        HttpRequestMessage validMgrApprove = Request(
            HttpMethod.Post,
            $"/api/org/admin/access-requests/{created.Id}/review",
            OrgSeedData.AdminPrangyaId,
            AppRoles.Admin);
        validMgrApprove.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Manager, $"MGR-{Guid.NewGuid():N}"[..10], "QA Lead",
            OrgSeedData.DeptProductId, OrgSeedData.MgrShrikanthId, "Approved manager"));
        (await client.SendAsync(validMgrApprove)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task CycleCreationAdminGuardsAndProductionStartupValidationEnforcePolicy()
    {
        HttpClient client = factory.CreateClient();

        // Cycle creation requires Admin and valid date range
        HttpRequestMessage nonAdminCycle = Request(
            HttpMethod.Post, "/api/org/cycles", OrgSeedData.MgrSwopnaId, AppRoles.Manager);
        nonAdminCycle.Content = JsonContent.Create(new CreateCycleRequest(
            "Q1 Cycle", "FY 2026-27", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), 3, 5));
        (await client.SendAsync(nonAdminCycle)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage badCycle = Request(
            HttpMethod.Post, "/api/org/cycles", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        badCycle.Content = JsonContent.Create(new CreateCycleRequest(
            "", "FY 2026-27", new DateOnly(2026, 7, 31), new DateOnly(2026, 7, 1), 5, 2));
        (await client.SendAsync(badCycle)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Admin users listing rejects non-admin and succeeds for admin
        (await client.SendAsync(Request(
            HttpMethod.Get, "/api/org/admin/users", OrgSeedData.EmpRakeshId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Request(
            HttpMethod.Get, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // Production startup rejects weak internal gateway secret
        await using WebApplicationFactory<Program> weakFactory = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Production");
            builder.UseSetting("InternalGateway:Secret", "short");
        });
        Action weakAct = () => weakFactory.CreateClient();
        weakAct.Should().Throw<InvalidOperationException>().WithMessage("*32 characters*");
    }

    [Fact]
    public async Task UserUpdateGuardsReportingEdgeCasesAndAccessReviewErrorBranchesWorkCorrectly()
    {
        HttpClient client = factory.CreateClient();

        // UpdateUser authorization & validation & reporting guards
        HttpRequestMessage nonAdminUpdate = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}", OrgSeedData.EmpRakeshId, AppRoles.Employee);
        nonAdminUpdate.Content = JsonContent.Create(new UpdateUserRequest(
            "Aarav Mehta", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee, true));
        (await client.SendAsync(nonAdminUpdate)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage invalidUpdate = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        invalidUpdate.Content = JsonContent.Create(new UpdateUserRequest(
            "", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee, true));
        (await client.SendAsync(invalidUpdate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage missingUser = Request(
            HttpMethod.Put, $"/api/org/admin/users/{Guid.NewGuid()}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        missingUser.Content = JsonContent.Create(new UpdateUserRequest(
            "Ghost", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee, true));
        (await client.SendAsync(missingUser)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        HttpRequestMessage invalidDept = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        invalidDept.Content = JsonContent.Create(new UpdateUserRequest(
            "Aarav Mehta", "SWE", Guid.NewGuid(), OrgSeedData.MgrSwopnaId, AppRoles.Employee, true));
        (await client.SendAsync(invalidDept)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empWithoutMgr = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empWithoutMgr.Content = JsonContent.Create(new UpdateUserRequest(
            "Aarav Mehta", "SWE", OrgSeedData.DeptEngId, null, AppRoles.Employee, true));
        (await client.SendAsync(empWithoutMgr)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage downgradeWithReports = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.MgrSwopnaId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        downgradeWithReports.Content = JsonContent.Create(new UpdateUserRequest(
            "Kavita Rao", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrShrikanthId, AppRoles.Employee, true));
        (await client.SendAsync(downgradeWithReports)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage missingMgrUpdate = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        missingMgrUpdate.Content = JsonContent.Create(new UpdateUserRequest(
            "Aarav Mehta", "SWE", OrgSeedData.DeptEngId, Guid.NewGuid(), AppRoles.Employee, true));
        (await client.SendAsync(missingMgrUpdate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empAsMgrUpdate = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpReshmaId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empAsMgrUpdate.Content = JsonContent.Create(new UpdateUserRequest(
            "Priya Nair", "SWE", OrgSeedData.DeptEngId, OrgSeedData.EmpRakeshId, AppRoles.Employee, true));
        (await client.SendAsync(empAsMgrUpdate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Internal can-manage edge cases (missing actor, employee actor, empty-snapshot cycle fallback)
        JsonElement missingActor = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/can-manage/{Guid.NewGuid()}/{OrgSeedData.EmpRakeshId}")))
            .Content.ReadFromJsonAsync<JsonElement>();
        missingActor.GetProperty("canManage").GetBoolean().Should().BeFalse();

        JsonElement empActor = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/can-manage/{OrgSeedData.EmpRakeshId}/{OrgSeedData.EmpReshmaId}")))
            .Content.ReadFromJsonAsync<JsonElement>();
        empActor.GetProperty("canManage").GetBoolean().Should().BeFalse();

        JsonElement fallbackCycle = await (await client.SendAsync(Request(
            HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrSwopnaId}/{OrgSeedData.EmpRakeshId}?cycleId={Guid.NewGuid()}")))
            .Content.ReadFromJsonAsync<JsonElement>();
        fallbackCycle.GetProperty("canManage").GetBoolean().Should().BeTrue();

        // Access request review branches: bad dept, bad mgr, employee-as-mgr, and deny with blank note
        string branchEmail = $"branch.{Guid.NewGuid():N}@andortech.com";
        HttpRequestMessage reqCreate = Request(
            HttpMethod.Post, "/api/org/access-requests", role: AppRoles.Pending, email: branchEmail);
        reqCreate.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Need portal access"));
        AccessRequestDto? reqDto = await (await client.SendAsync(reqCreate)).Content.ReadFromJsonAsync<AccessRequestDto>();

        HttpRequestMessage badDeptReview = Request(
            HttpMethod.Post, $"/api/org/admin/access-requests/{reqDto!.Id}/review", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        badDeptReview.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Employee, null, "SWE", Guid.NewGuid(), OrgSeedData.MgrSwopnaId, null));
        (await client.SendAsync(badDeptReview)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage badMgrReview = Request(
            HttpMethod.Post, $"/api/org/admin/access-requests/{reqDto.Id}/review", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        badMgrReview.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Employee, null, "SWE", OrgSeedData.DeptEngId, Guid.NewGuid(), null));
        (await client.SendAsync(badMgrReview)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empMgrReview = Request(
            HttpMethod.Post, $"/api/org/admin/access-requests/{reqDto.Id}/review", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empMgrReview.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Employee, null, "SWE", OrgSeedData.DeptEngId, OrgSeedData.EmpRakeshId, null));
        (await client.SendAsync(empMgrReview)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage blankNoteDeny = Request(
            HttpMethod.Post, $"/api/org/admin/access-requests/{reqDto.Id}/review", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        blankNoteDeny.Content = JsonContent.Create(new ReviewAccessRequest(
            "Denied", null, null, null, null, null, "   "));
        HttpResponseMessage blankDenyResp = await client.SendAsync(blankNoteDeny);
        blankDenyResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await blankDenyResp.Content.ReadFromJsonAsync<AccessRequestDto>())!.DecisionNote.Should().BeNull();

        // Missing internal resources + can-manage without cycleId
        (await client.SendAsync(Request(HttpMethod.Get, $"/internal/departments/{Guid.NewGuid()}")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.SendAsync(Request(HttpMethod.Get, $"/internal/cycles/{Guid.NewGuid()}")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        JsonElement noCycleManage = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/can-manage/{OrgSeedData.MgrSwopnaId}/{OrgSeedData.EmpRakeshId}")))
            .Content.ReadFromJsonAsync<JsonElement>();
        noCycleManage.GetProperty("canManage").GetBoolean().Should().BeTrue();

        // Update self-reporting guard
        HttpRequestMessage selfMgrUpdate = Request(
            HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.MgrSwopnaId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        selfMgrUpdate.Content = JsonContent.Create(new UpdateUserRequest(
            "Kavita Rao", "Eng Manager", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Manager, true));
        (await client.SendAsync(selfMgrUpdate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Create user validation & guard branches
        HttpRequestMessage nonAdminCreate = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.EmpRakeshId, AppRoles.Employee);
        nonAdminCreate.Content = JsonContent.Create(new CreateUserRequest(
            "EMP-990", "Test User", "t990@andortech.com", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee));
        (await client.SendAsync(nonAdminCreate)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpRequestMessage badDeptCreate = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        badDeptCreate.Content = JsonContent.Create(new CreateUserRequest(
            "EMP-991", "Test User", "t991@andortech.com", "SWE", Guid.NewGuid(), OrgSeedData.MgrSwopnaId, AppRoles.Employee));
        (await client.SendAsync(badDeptCreate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage missingMgrCreate = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        missingMgrCreate.Content = JsonContent.Create(new CreateUserRequest(
            "EMP-992", "Test User", "t992@andortech.com", "SWE", OrgSeedData.DeptEngId, Guid.NewGuid(), AppRoles.Employee));
        (await client.SendAsync(missingMgrCreate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empMgrCreate = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empMgrCreate.Content = JsonContent.Create(new CreateUserRequest(
            "EMP-993", "Test User", "t993@andortech.com", "SWE", OrgSeedData.DeptEngId, OrgSeedData.EmpRakeshId, AppRoles.Employee));
        (await client.SendAsync(empMgrCreate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empNoMgrCreate = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empNoMgrCreate.Content = JsonContent.Create(new CreateUserRequest(
            "EMP-994", "Test User", "t994@andortech.com", "SWE", OrgSeedData.DeptEngId, null, AppRoles.Employee));
        (await client.SendAsync(empNoMgrCreate)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Inactive employee reactivation through access request approval + display name derivation
        string reactEmail = $"john.doe_{Guid.NewGuid():N}"[..20] + "@andortech.com";
        HttpRequestMessage createInactiveTarget = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        createInactiveTarget.Content = JsonContent.Create(new CreateUserRequest(
            $"RE-{Guid.NewGuid():N}"[..9], "John Doe", reactEmail, "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee));
        HttpResponseMessage createdTargetResp = await client.SendAsync(createInactiveTarget);
        createdTargetResp.StatusCode.Should().Be(HttpStatusCode.Created);
        EmployeeSummaryDto? createdTarget = await createdTargetResp.Content.ReadFromJsonAsync<EmployeeSummaryDto>();

        HttpRequestMessage deactivateReq = Request(
            HttpMethod.Put, $"/api/org/admin/users/{createdTarget!.Id}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        deactivateReq.Content = JsonContent.Create(new UpdateUserRequest(
            "John Doe", "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee, false));
        (await client.SendAsync(deactivateReq)).StatusCode.Should().Be(HttpStatusCode.OK);

        HttpRequestMessage reactSubmit = Request(
            HttpMethod.Post, "/api/org/access-requests", role: AppRoles.Pending, email: reactEmail, fullName: "   ");
        reactSubmit.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Returning employee"));
        AccessRequestDto? reactReq = await (await client.SendAsync(reactSubmit)).Content.ReadFromJsonAsync<AccessRequestDto>();

        HttpRequestMessage reactApprove = Request(
            HttpMethod.Post, $"/api/org/admin/access-requests/{reactReq!.Id}/review", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        reactApprove.Content = JsonContent.Create(new ReviewAccessRequest(
            "Approved", AppRoles.Employee, null, "Senior SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, null));
        (await client.SendAsync(reactApprove)).StatusCode.Should().Be(HttpStatusCode.OK);

        // Email validation + NormalizeEmail(null) + Manager without L1 update
        HttpRequestMessage unauthInvalidEmail = Request(
            HttpMethod.Post, "/api/org/access-requests", role: AppRoles.Pending, email: "invalid-email");
        unauthInvalidEmail.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Testing"));
        (await client.SendAsync(unauthInvalidEmail)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        HttpRequestMessage badEmailWithActor = Request(
            HttpMethod.Post, "/api/org/access-requests", OrgSeedData.EmpRakeshId, AppRoles.Employee, email: "invalid-email");
        badEmailWithActor.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Testing"));
        (await client.SendAsync(badEmailWithActor)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage blankEmailSubmit = Request(
            HttpMethod.Post, "/api/org/access-requests", OrgSeedData.EmpRakeshId, AppRoles.Employee, email: "   ");
        blankEmailSubmit.Content = JsonContent.Create(new CreateAccessRequest(AppRoles.Employee, "Testing"));
        (await client.SendAsync(blankEmailSubmit)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        OrgService.Services.AccessRequestService.NormalizeEmail(null).Should().BeEmpty();

        HttpRequestMessage promoteMgrNoL1 = Request(
            HttpMethod.Put, $"/api/org/admin/users/{createdTarget.Id}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        promoteMgrNoL1.Content = JsonContent.Create(new UpdateUserRequest(
            "John Doe", "Eng Manager", OrgSeedData.DeptEngId, null, AppRoles.Manager, true));
        (await client.SendAsync(promoteMgrNoL1)).StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
