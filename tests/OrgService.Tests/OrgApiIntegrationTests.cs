using System.Net;
using System.Net.Http.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;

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
        req.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (role).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        return req;
    }

    [Fact]
    public async Task Cycles_CanBeEditedAndOnlyDraftsSoftDeleted_ByAdmin()
    {
        HttpClient client = factory.CreateClient();
        var request = new CreateCycleRequest("Temp Cycle", "FY 2027-28", new DateOnly(2027, 4, 1), new DateOnly(2027, 4, 30));

        async Task<HttpResponseMessage> Send(HttpMethod method, string url, string role = AppRoles.Admin, object? body = null)
        {
            HttpRequestMessage message = WithHeaders(method, url, OrgSeedData.AdminPrangyaId, role);
            message.Content = body is null ? null : JsonContent.Create(body, body.GetType());
            return await client.SendAsync(message);
        }

        HttpResponseMessage created = await Send(HttpMethod.Post, "/api/org/cycles", body: request);
        Guid id = (await created.Content.ReadFromJsonAsync<CycleDto>())!.Id;
        string url = $"/api/org/cycles/{id}";
        string delete = $"{url}?reason=Created by mistake";

        (await Send(HttpMethod.Put, url, AppRoles.Manager, request)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Send(HttpMethod.Delete, delete, AppRoles.Manager)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Send(HttpMethod.Put, url, body: request with { Name = "" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Send(HttpMethod.Put, $"/api/org/cycles/{Guid.NewGuid()}", body: request)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Send(HttpMethod.Delete, $"/api/org/cycles/{Guid.NewGuid()}?reason=Created by mistake")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Send(HttpMethod.Delete, $"{url}?reason=no")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Send(HttpMethod.Delete, url)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Send(HttpMethod.Delete, $"/api/org/cycles/{OrgSeedData.ActiveCycleId}?reason=Created by mistake"))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await Send(HttpMethod.Put, url, body: request with { Name = "Renamed Cycle" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await (await Send(HttpMethod.Get, "/api/org/cycles")).Content.ReadFromJsonAsync<List<CycleDto>>())!
            .Should().Contain(c => c.Id == id && c.Name == "Renamed Cycle");

        (await Send(HttpMethod.Delete, delete)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await (await Send(HttpMethod.Get, "/api/org/cycles")).Content.ReadFromJsonAsync<List<CycleDto>>())!
            .Should().NotContain(c => c.Id == id);
        (await Send(HttpMethod.Delete, delete)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        HttpResponseMessage second = await Send(HttpMethod.Post, "/api/org/cycles", body: request);
        string cycle = $"/api/org/cycles/{(await second.Content.ReadFromJsonAsync<CycleDto>())!.Id}";
        const string Why = "?reason=Late corrections";
        (await Send(HttpMethod.Post, $"{cycle}/close")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, $"{cycle}/reopen{Why}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, $"{cycle}/activate")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, "/api/org/cycles", body: request with { Name = "second temp" }))
            .StatusCode.Should().Be(HttpStatusCode.Created);
        (await Send(HttpMethod.Post, "/api/org/cycles", body: request with { Name = "SECOND TEMP" }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Put, cycle, body: request with { Name = "Second Temp" }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        string seeded = $"/api/org/cycles/{OrgSeedData.ActiveCycleId}";
        (await Send(HttpMethod.Post, $"{seeded}/close")).EnsureSuccessStatusCode();
        (await Send(HttpMethod.Post, $"{cycle}/activate")).EnsureSuccessStatusCode();
        (await Send(HttpMethod.Post, $"{cycle}/close", AppRoles.Manager)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Send(HttpMethod.Post, $"{cycle}/close")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Send(HttpMethod.Put, cycle, body: request)).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, $"{cycle}/activate")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, $"{cycle}/reopen{Why}", AppRoles.Manager)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Send(HttpMethod.Post, $"{cycle}/reopen")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Send(HttpMethod.Post, $"/api/org/cycles/{Guid.NewGuid()}/close")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Send(HttpMethod.Post, $"/api/org/cycles/{Guid.NewGuid()}/reopen{Why}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await Send(HttpMethod.Post, $"{cycle}/reopen{Why}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Send(HttpMethod.Post, $"{seeded}/reopen{Why}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Send(HttpMethod.Post, $"{cycle}/close")).EnsureSuccessStatusCode();
        (await Send(HttpMethod.Post, $"{seeded}/reopen{Why}")).EnsureSuccessStatusCode();

        using IServiceScope scope = factory.Services.CreateScope();
        OrgDbContext db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
        AppraisalCycle kept = db.AppraisalCycles.IgnoreQueryFilters().Single(c => c.Id == id);
        kept.DeletedBy.Should().Be(OrgSeedData.AdminPrangyaId);
        kept.DeleteReason.Should().Be("Created by mistake");
        db.CycleEvents.Select(e => e.Action).ToList().Should().Contain(["Closed", "Reopened"]);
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

        string seededCycle = $"/api/org/cycles/{OrgSeedData.ActiveCycleId}";
        (await client.SendAsync(WithHeaders(HttpMethod.Post, $"{seededCycle}/close", OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .EnsureSuccessStatusCode();

        HttpRequestMessage adminActivate = WithHeaders(HttpMethod.Post, $"/api/org/cycles/{created!.Id}/activate", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        HttpResponseMessage activatedResp = await client.SendAsync(adminActivate);
        activatedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        CycleDto? activated = await activatedResp.Content.ReadFromJsonAsync<CycleDto>();
        activated!.Status.Should().Be("Active");
        activated.SnapshotCount.Should().BeGreaterThanOrEqualTo(5);

        // leave the shared fixture with the seeded cycle active again
        (await client.SendAsync(WithHeaders(HttpMethod.Post, $"/api/org/cycles/{created.Id}/close", OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .EnsureSuccessStatusCode();
        (await client.SendAsync(WithHeaders(HttpMethod.Post, $"{seededCycle}/reopen?reason=Restore the seeded cycle", OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .EnsureSuccessStatusCode();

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
