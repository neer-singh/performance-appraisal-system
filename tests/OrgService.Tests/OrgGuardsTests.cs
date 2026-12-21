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

public class OrgGuardsTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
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
    public async Task UserUpdateGuardsAndReportingEdgeCasesWorkCorrectly()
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

        // A new person can be made a manager without a manager above
        string reactEmail = $"john.doe_{Guid.NewGuid():N}"[..20] + "@andortech.com";
        HttpRequestMessage createInactiveTarget = Request(
            HttpMethod.Post, "/api/org/admin/users", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        createInactiveTarget.Content = JsonContent.Create(new CreateUserRequest(
            $"RE-{Guid.NewGuid():N}"[..9], "John Doe", reactEmail, "SWE", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Employee));
        HttpResponseMessage createdTargetResp = await client.SendAsync(createInactiveTarget);
        createdTargetResp.StatusCode.Should().Be(HttpStatusCode.Created);
        EmployeeSummaryDto? createdTarget = await createdTargetResp.Content.ReadFromJsonAsync<EmployeeSummaryDto>();

        HttpRequestMessage promoteMgrNoL1 = Request(
            HttpMethod.Put, $"/api/org/admin/users/{createdTarget.Id}", OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        promoteMgrNoL1.Content = JsonContent.Create(new UpdateUserRequest(
            "John Doe", "Eng Manager", OrgSeedData.DeptEngId, null, AppRoles.Manager, true));
        (await client.SendAsync(promoteMgrNoL1)).StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
