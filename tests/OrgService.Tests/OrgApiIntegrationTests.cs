using System.Net;
using System.Net.Http.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

using OrgService.Contracts;
using OrgService.Data;

namespace OrgService.Tests;

public class OrgApiFactory : WebApplicationFactory<Program>
{
    private readonly string _inMemoryDbName = $"org_test_{Guid.NewGuid():N}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("UseInMemoryDb", "true");
        builder.UseSetting("InMemoryDbName", _inMemoryDbName);
        builder.UseSetting("InternalGateway:Secret", "test-secret");
        builder.ConfigureAppConfiguration((_, cfg) =>
        {
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["UseInMemoryDb"] = "true",
                ["InMemoryDbName"] = _inMemoryDbName,
                ["InternalGateway:Secret"] = "test-secret"
            });
        });
    }
}

public class OrgApiIntegrationTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private static HttpRequestMessage WithHeaders(HttpMethod method, string url, Guid actorId, string role)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        req.Headers.Add(InternalHeaders.UserId, actorId.ToString());
        req.Headers.Add(InternalHeaders.UserRoles, role);
        return req;
    }

    [Fact]
    public async Task ReportingTree_VerifiesManagerUnderManagerHierarchy()
    {
        HttpClient client = factory.CreateClient();

        // Kavita (Manager) directly manages Aarav (L1)
        HttpRequestMessage l1Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrSwopnaId}/{OrgSeedData.EmpRakeshId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrSwopnaId, AppRoles.Manager);
        CanManageResponse? l1Resp = await (await client.SendAsync(l1Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l1Resp!.CanManage.Should().BeTrue();
        l1Resp.Relationship.Should().Be("L1");

        // Niraj (Senior Manager) directly manages Kavita (L1) AND skip-level manages Aarav (L2)
        HttpRequestMessage mgrToMgrReq = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrShrikanthId}/{OrgSeedData.MgrSwopnaId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrShrikanthId, AppRoles.Manager);
        CanManageResponse? mgrToMgrResp = await (await client.SendAsync(mgrToMgrReq)).Content.ReadFromJsonAsync<CanManageResponse>();
        mgrToMgrResp!.CanManage.Should().BeTrue();
        mgrToMgrResp.Relationship.Should().Be("L1");

        HttpRequestMessage l2Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrShrikanthId}/{OrgSeedData.EmpRakeshId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrShrikanthId, AppRoles.Manager);
        CanManageResponse? l2Resp = await (await client.SendAsync(l2Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l2Resp!.CanManage.Should().BeTrue();
        l2Resp.Relationship.Should().Be("L2");

        // Subordinate Manager (Kavita) CANNOT manage superior Manager (Niraj), and Employee CANNOT manage anyone
        HttpRequestMessage upwardReq = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrSwopnaId}/{OrgSeedData.MgrShrikanthId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrSwopnaId, AppRoles.Manager);
        CanManageResponse? upwardResp = await (await client.SendAsync(upwardReq)).Content.ReadFromJsonAsync<CanManageResponse>();
        upwardResp!.CanManage.Should().BeFalse();

        HttpRequestMessage empTreeReq = WithHeaders(HttpMethod.Get, "/api/org/team", OrgSeedData.EmpRakeshId, AppRoles.Employee);
        (await client.SendAsync(empTreeReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AdminPortal_CanCreateCycleAndManageUsers()
    {
        HttpClient client = factory.CreateClient();

        // Non-Admin blocked from cycle creation and admin users
        HttpRequestMessage empReq = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.EmpRakeshId, AppRoles.Employee);
        empReq.Content = JsonContent.Create(new CreateCycleRequest("Unauthorized Cycle", "FY27", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)));
        (await client.SendAsync(empReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Employee without L1ManagerId must be rejected; Employee cannot be assigned as another user's manager
        HttpRequestMessage noMgrReq = WithHeaders(HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        noMgrReq.Content = JsonContent.Create(new CreateUserRequest("EMP-099", "Orphan User", "orphan@andortech.com", "QA", OrgSeedData.DeptEngId, null, AppRoles.Employee));
        (await client.SendAsync(noMgrReq)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage empAsMgrReq = WithHeaders(HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empAsMgrReq.Content = JsonContent.Create(new CreateUserRequest("EMP-098", "Bad Hierarchy", "bad@andortech.com", "QA", OrgSeedData.DeptEngId, OrgSeedData.EmpRakeshId, AppRoles.Employee));
        (await client.SendAsync(empAsMgrReq)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Admin creates and activates cycle -> snapshots 5+ active users
        HttpRequestMessage adminCreate = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        adminCreate.Content = JsonContent.Create(new CreateCycleRequest("Mid-Year Check-in", "FY 2026-27", new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)));
        HttpResponseMessage createdResp = await client.SendAsync(adminCreate);
        createdResp.StatusCode.Should().Be(HttpStatusCode.Created);
        CycleDto? created = await createdResp.Content.ReadFromJsonAsync<CycleDto>();

        HttpRequestMessage adminActivate = WithHeaders(HttpMethod.Post, $"/api/org/cycles/{created!.Id}/activate", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        HttpResponseMessage activatedResp = await client.SendAsync(adminActivate);
        activatedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        CycleDto? activated = await activatedResp.Content.ReadFromJsonAsync<CycleDto>();
        activated!.Status.Should().Be("Active");
        activated.SnapshotCount.Should().BeGreaterThanOrEqualTo(5);

        // Admin lists users
        HttpRequestMessage usersReq = WithHeaders(HttpMethod.Get, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        List<EmployeeSummaryDto>? users = await (await client.SendAsync(usersReq)).Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        users!.Should().HaveCount(7);
    }

    [Fact]
    public async Task AdminUserCreation_RejectsNormalizedDuplicateEmployeeCodeAndEmail()
    {
        HttpClient client = factory.CreateClient();
        CreateUserRequest duplicateCode = new(" emp-001 ", "New User", "new.user@andortech.com", "QA",
            OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee);
        HttpRequestMessage codeRequest = WithHeaders(HttpMethod.Post, "/api/org/admin/users",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        codeRequest.Content = JsonContent.Create(duplicateCode);

        CreateUserRequest duplicateEmail = new("EMP-099", "New User", "PRANGYA@ANDORTECH.COM", "QA",
            OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee);
        HttpRequestMessage emailRequest = WithHeaders(HttpMethod.Post, "/api/org/admin/users",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        emailRequest.Content = JsonContent.Create(duplicateEmail);

        (await client.SendAsync(codeRequest)).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await client.SendAsync(emailRequest)).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task AdminCannotDeactivateManagerWithActiveDirectReports()
    {
        HttpClient client = factory.CreateClient();
        HttpRequestMessage request = WithHeaders(HttpMethod.Put,
            $"/api/org/admin/users/{OrgSeedData.MgrSwopnaId}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        request.Content = JsonContent.Create(new UpdateUserRequest("Kavita Rao", "Engineering Manager",
            OrgSeedData.DeptEngId, OrgSeedData.MgrShrikanthId, AppRoles.Manager, false));

        (await client.SendAsync(request)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
