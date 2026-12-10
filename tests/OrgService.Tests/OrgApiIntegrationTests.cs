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
        builder.UseSetting("DevAuth:Enabled", "true");
        builder.ConfigureAppConfiguration((_, cfg) =>
        {
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["UseInMemoryDb"] = "true",
                ["InternalGateway:Secret"] = "test-secret",
                ["DevAuth:Enabled"] = "true"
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
    public async Task ReportingTree_VerifiesL1AndL2AndBlocksUnrelated()
    {
        var client = factory.CreateClient();

        var l1Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.L1NirajId}/{OrgSeedData.EmpAaravId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.L1NirajId, AppRoles.L1Manager);
        var l1Resp = await (await client.SendAsync(l1Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l1Resp!.CanManage.Should().BeTrue();
        l1Resp.Relationship.Should().Be("L1");

        var l2Req = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.L2PrangyaId}/{OrgSeedData.EmpAaravId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.L2PrangyaId, AppRoles.L2Manager);
        var l2Resp = await (await client.SendAsync(l2Req)).Content.ReadFromJsonAsync<CanManageResponse>();
        l2Resp!.CanManage.Should().BeTrue();
        l2Resp.Relationship.Should().Be("L2");

        var unrelatedReq = WithHeaders(HttpMethod.Get,
            $"/internal/reporting/can-manage/{OrgSeedData.L1KavitaId}/{OrgSeedData.EmpAaravId}?cycleId={OrgSeedData.ActiveCycleId}",
            OrgSeedData.L1KavitaId, AppRoles.L1Manager);
        var unrelatedResp = await (await client.SendAsync(unrelatedReq)).Content.ReadFromJsonAsync<CanManageResponse>();
        unrelatedResp!.CanManage.Should().BeFalse();
    }

    [Fact]
    public async Task CycleCreationAndActivation_EnforcesHrRole_AndCreatesSnapshots()
    {
        var client = factory.CreateClient();

        var empReq = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.EmpAaravId, AppRoles.Employee);
        empReq.Content = JsonContent.Create(new CreateCycleRequest("Unauthorized Cycle", "FY27", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)));
        (await client.SendAsync(empReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var hrCreate = WithHeaders(HttpMethod.Post, "/api/org/cycles", OrgSeedData.HrMeeraId, AppRoles.Hr);
        hrCreate.Content = JsonContent.Create(new CreateCycleRequest("Mid-Year Check-in", "FY 2026-27", new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)));
        var createdResp = await client.SendAsync(hrCreate);
        createdResp.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createdResp.Content.ReadFromJsonAsync<CycleDto>();

        var hrActivate = WithHeaders(HttpMethod.Post, $"/api/org/cycles/{created!.Id}/activate", OrgSeedData.HrMeeraId, AppRoles.Hr);
        var activatedResp = await client.SendAsync(hrActivate);
        activatedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        var activated = await activatedResp.Content.ReadFromJsonAsync<CycleDto>();
        activated!.Status.Should().Be("Active");
        activated.SnapshotCount.Should().BeGreaterThanOrEqualTo(10);
    }
}
