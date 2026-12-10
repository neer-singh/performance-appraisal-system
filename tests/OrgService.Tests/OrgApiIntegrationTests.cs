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
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("UseInMemoryDb", "true");
        builder.UseSetting("InternalGateway:Secret", "test-secret");
        builder.ConfigureAppConfiguration((_, cfg) =>
        {
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["UseInMemoryDb"] = "true",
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
        var client = factory.CreateClient();

        // Kavita (Manager) directly manages Aarav (L1)
        var l1Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrKavitaId}/{OrgSeedData.EmpAaravId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrKavitaId, AppRoles.Manager);
        var l1Resp = await (await client.SendAsync(l1Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l1Resp!.CanManage.Should().BeTrue();
        l1Resp.Relationship.Should().Be("L1");

        // Niraj (Senior Manager) directly manages Kavita (L1) AND skip-level manages Aarav (L2)
        var mgrToMgrReq = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrNirajId}/{OrgSeedData.MgrKavitaId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrNirajId, AppRoles.Manager);
        var mgrToMgrResp = await (await client.SendAsync(mgrToMgrReq)).Content.ReadFromJsonAsync<CanManageResponse>();
        mgrToMgrResp!.CanManage.Should().BeTrue();
        mgrToMgrResp.Relationship.Should().Be("L1");

        var l2Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrNirajId}/{OrgSeedData.EmpAaravId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrNirajId, AppRoles.Manager);
        var l2Resp = await (await client.SendAsync(l2Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l2Resp!.CanManage.Should().BeTrue();
        l2Resp.Relationship.Should().Be("L2");

        // Subordinate Manager (Kavita) CANNOT manage superior Manager (Niraj), and Employee CANNOT manage anyone
        var upwardReq = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.MgrKavitaId}/{OrgSeedData.MgrNirajId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.MgrKavitaId, AppRoles.Manager);
        var upwardResp = await (await client.SendAsync(upwardReq)).Content.ReadFromJsonAsync<CanManageResponse>();
        upwardResp!.CanManage.Should().BeFalse();

        var empTreeReq = WithHeaders(HttpMethod.Get, "/api/org/team", OrgSeedData.EmpAaravId, AppRoles.Employee);
        (await client.SendAsync(empTreeReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AdminPortal_CanCreateCycleAndManageUsers()
    {
        var client = factory.CreateClient();

        // Non-Admin blocked from cycle creation and admin users
        var empReq = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.EmpAaravId, AppRoles.Employee);
        empReq.Content = JsonContent.Create(new CreateCycleRequest("Unauthorized Cycle", "FY27", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)));
        (await client.SendAsync(empReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Employee without L1ManagerId must be rejected; Employee cannot be assigned as another user's manager
        var noMgrReq = WithHeaders(HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        noMgrReq.Content = JsonContent.Create(new CreateUserRequest("EMP-099", "Orphan User", "orphan@andortech.com", "QA", OrgSeedData.DeptEngId, null, AppRoles.Employee));
        (await client.SendAsync(noMgrReq)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var empAsMgrReq = WithHeaders(HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        empAsMgrReq.Content = JsonContent.Create(new CreateUserRequest("EMP-098", "Bad Hierarchy", "bad@andortech.com", "QA", OrgSeedData.DeptEngId, OrgSeedData.EmpAaravId, AppRoles.Employee));
        (await client.SendAsync(empAsMgrReq)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Admin creates and activates cycle -> snapshots 5+ active users
        var adminCreate = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        adminCreate.Content = JsonContent.Create(new CreateCycleRequest("Mid-Year Check-in", "FY 2026-27", new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)));
        var createdResp = await client.SendAsync(adminCreate);
        createdResp.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createdResp.Content.ReadFromJsonAsync<CycleDto>();

        var adminActivate = WithHeaders(HttpMethod.Post, $"/api/org/cycles/{created!.Id}/activate", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        var activatedResp = await client.SendAsync(adminActivate);
        activatedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        var activated = await activatedResp.Content.ReadFromJsonAsync<CycleDto>();
        activated!.Status.Should().Be("Active");
        activated.SnapshotCount.Should().BeGreaterThanOrEqualTo(5);

        // Admin lists users
        var usersReq = WithHeaders(HttpMethod.Get, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        var users = await (await client.SendAsync(usersReq)).Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        users!.Should().HaveCount(5);
    }
}
