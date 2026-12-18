using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;

namespace OrgService.Tests;

public class OrgDirectoryAndHierarchyTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private const string Secret = "test-secret";

    private static HttpRequestMessage Request(HttpMethod method, string url, Guid? actorId = null, string? role = null)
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
        return request;
    }

    [Fact]
    public async Task DirectoryAndMeEndpointsReturnSeededDataAndHandleMissingActors()
    {
        HttpClient client = factory.CreateClient();

        (await client.GetAsync("/health")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/me"))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/me", Guid.NewGuid()))).StatusCode.Should().Be(HttpStatusCode.NotFound);

        HttpResponseMessage meResponse = await client.SendAsync(Request(
            HttpMethod.Get, "/api/org/me", OrgSeedData.EmpRakeshId, AppRoles.Employee));
        meResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        EmployeeSummaryDto? me = await meResponse.Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        me!.FullName.Should().Be("Rakesh Mandal");
        me.L1ManagerName.Should().Be("Swopna Rani");
        me.L2ManagerName.Should().Be("Shrikanth Rao");

        List<EmployeeSummaryDto>? switcher = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/users-switcher")))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        switcher!.Select(x => x.EmployeeCode).Should().BeInAscendingOrder();

        List<DepartmentDto>? departments = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/departments")))
            .Content.ReadFromJsonAsync<List<DepartmentDto>>();
        departments!.Select(x => x.Name).Should().BeInAscendingOrder();

        List<CycleDto>? cycles = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/cycles")))
            .Content.ReadFromJsonAsync<List<CycleDto>>();
        cycles.Should().Contain(x => x.Id == OrgSeedData.ActiveCycleId && x.SnapshotCount >= 5);
    }

    [Fact]
    public async Task InternalEndpointsEnforceGatewaySecretAndReturnNotFoundForMissingEntities()
    {
        HttpClient client = factory.CreateClient();

        (await client.GetAsync($"/internal/users/{OrgSeedData.EmpRakeshId}"))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        HttpRequestMessage wrongSecret = new(HttpMethod.Get, $"/internal/users/{OrgSeedData.EmpRakeshId}");
        wrongSecret.Headers.Add(InternalHeaders.GatewaySecret, "wrong-secret");
        (await client.SendAsync(wrongSecret)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        (await client.SendAsync(Request(HttpMethod.Get, $"/internal/users/{Guid.NewGuid()}")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.SendAsync(Request(HttpMethod.Get, $"/internal/departments/{Guid.NewGuid()}")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.SendAsync(Request(HttpMethod.Get, $"/internal/cycles/{Guid.NewGuid()}")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);

        EmployeeSummaryDto? employee = await (await client.SendAsync(
            Request(HttpMethod.Get, $"/internal/users/{OrgSeedData.EmpRakeshId}")))
            .Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        employee!.DepartmentName.Should().Be("Engineering");

        HttpResponseMessage identityResponse = await client.SendAsync(Request(
            HttpMethod.Get,
            "/internal/users/by-email?email=rakesh%40andortech.com"));
        identityResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement identity = await identityResponse.Content.ReadFromJsonAsync<JsonElement>();
        identity.GetProperty("id").GetGuid().Should().Be(OrgSeedData.EmpRakeshId);
        identity.GetProperty("email").GetString().Should().Be("rakesh@andortech.com");
        identity.GetProperty("role").GetString().Should().Be(AppRoles.Employee);

        (await client.SendAsync(Request(
            HttpMethod.Get,
            "/internal/users/by-email?email=missing%40andortech.com")))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.SendAsync(Request(
            HttpMethod.Get,
            "/internal/users/by-email?email=invalid")))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ManagerTeamAndInternalTreeHonorCycleHierarchyAndAdminScope()
    {
        HttpClient client = factory.CreateClient();

        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/team", null, AppRoles.Manager)))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/team", OrgSeedData.EmpRakeshId, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        List<EmployeeSummaryDto>? managerTeam = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/api/org/team?cycleId={OrgSeedData.ActiveCycleId}", OrgSeedData.MgrShrikanthId, AppRoles.Manager)))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        managerTeam!.Select(x => x.Id).Should().Contain(
            [OrgSeedData.MgrSwopnaId, OrgSeedData.EmpRakeshId]);
        managerTeam.Should().NotContain(x => x.Id == OrgSeedData.EmpReshmaId);

        List<EmployeeSummaryDto>? adminTeam = await (await client.SendAsync(Request(
            HttpMethod.Get, "/api/org/team", OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        adminTeam.Should().NotContain(x => x.Id == OrgSeedData.AdminPrangyaId);
        adminTeam.Should().Contain(x => x.Id == OrgSeedData.EmpRakeshId);

        List<EmployeeSummaryDto>? employeeTree = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/tree/{OrgSeedData.EmpRakeshId}?cycleId={OrgSeedData.ActiveCycleId}")))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        employeeTree.Should().BeEmpty();

        List<EmployeeSummaryDto>? allUsers = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/tree/{Guid.NewGuid()}?includeAllForAdmin=true")))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        allUsers.Should().Contain(x => x.Id == OrgSeedData.AdminPrangyaId);
        allUsers.Should().Contain(x => x.Id == OrgSeedData.EmpRakeshId);
    }

    [Fact]
    public async Task CreatingAndReparentingManagerSynchronizesDirectReportAndCycleSnapshots()
    {
        HttpClient client = factory.CreateClient();
        Guid managerId;
        Guid employeeId;

        HttpRequestMessage createManager = Request(HttpMethod.Post, "/api/org/admin/users",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        createManager.Content = JsonContent.Create(new CreateUserRequest(
            $"MGR-{Guid.NewGuid():N}"[..12], " Temporary Manager ", "manager-" + Guid.NewGuid().ToString("N") + "@example.com",
            " Team Lead ", OrgSeedData.DeptEngId, null, AppRoles.Manager));
        HttpResponseMessage managerResponse = await client.SendAsync(createManager);
        managerResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        EmployeeSummaryDto? manager = await managerResponse.Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        managerId = manager!.Id;
        manager.FullName.Should().Be("Temporary Manager");

        HttpRequestMessage createEmployee = Request(HttpMethod.Post, "/api/org/admin/users",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        createEmployee.Content = JsonContent.Create(new CreateUserRequest(
            $"EMP-{Guid.NewGuid():N}"[..12], "Temporary Report", Guid.NewGuid().ToString("N") + "@example.com",
            "Engineer", OrgSeedData.DeptEngId, managerId, AppRoles.Employee));
        HttpResponseMessage employeeResponse = await client.SendAsync(createEmployee);
        employeeResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        EmployeeSummaryDto? employee = await employeeResponse.Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        employeeId = employee!.Id;
        employee.L2ManagerId.Should().BeNull();

        HttpRequestMessage updateManager = Request(HttpMethod.Put, $"/api/org/admin/users/{managerId}",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        updateManager.Content = JsonContent.Create(new UpdateUserRequest(
            "Temporary Manager", "Team Lead", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Manager));
        (await client.SendAsync(updateManager)).StatusCode.Should().Be(HttpStatusCode.OK);

        EmployeeSummaryDto? updatedReport = await (await client.SendAsync(
            Request(HttpMethod.Get, $"/internal/users/{employeeId}")))
            .Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        updatedReport!.L1ManagerId.Should().Be(managerId);
        updatedReport.L2ManagerId.Should().Be(OrgSeedData.MgrSwopnaId);

        List<EmployeeSummaryDto>? skipLevelTree = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/tree/{OrgSeedData.MgrShrikanthId}?cycleId={OrgSeedData.ActiveCycleId}")))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        skipLevelTree.Should().Contain(x =>
            x.Id == employeeId && x.L1ManagerId == managerId && x.L2ManagerId == OrgSeedData.MgrSwopnaId);
    }

    [Fact]
    public async Task CycleReportingTreeKeepsJoiningDateAndResponsibility()
    {
        HttpClient client = factory.CreateClient();

        EmployeeSummaryDto? direct = await (await client.SendAsync(
            Request(HttpMethod.Get, $"/internal/users/{OrgSeedData.EmpRakeshId}")))
            .Content.ReadFromJsonAsync<EmployeeSummaryDto>();
        List<EmployeeSummaryDto>? tree = await (await client.SendAsync(Request(
            HttpMethod.Get, $"/internal/reporting/tree/{OrgSeedData.MgrSwopnaId}?cycleId={OrgSeedData.ActiveCycleId}")))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();

        direct!.JoinedAtUtc.Should().NotBeNull();
        tree!.Single(x => x.Id == OrgSeedData.EmpRakeshId).JoinedAtUtc.Should().Be(direct.JoinedAtUtc);
    }

    [Fact]
    public async Task UserUpdateRejectsSelfReportingAndCircularHierarchy()
    {
        HttpClient client = factory.CreateClient();

        HttpRequestMessage selfReport = Request(HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        selfReport.Content = JsonContent.Create(new UpdateUserRequest(
            "Aarav Mehta", "Engineer", OrgSeedData.DeptEngId, OrgSeedData.EmpRakeshId, AppRoles.Employee));
        (await client.SendAsync(selfReport)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpRequestMessage circular = Request(HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.MgrShrikanthId}",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin);
        circular.Content = JsonContent.Create(new UpdateUserRequest(
            "Niraj Singh", "Senior Manager", OrgSeedData.DeptEngId, OrgSeedData.MgrSwopnaId, AppRoles.Manager));
        HttpResponseMessage circularResponse = await client.SendAsync(circular);
        circularResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await circularResponse.Content.ReadAsStringAsync()).Should().Contain("Circular manager reporting hierarchy");
    }

    [Fact]
    public async Task CycleActivationRejectsMissingAndClosedCycles()
    {
        HttpClient client = factory.CreateClient();

        (await client.SendAsync(Request(HttpMethod.Post, $"/api/org/cycles/{Guid.NewGuid()}/activate",
            OrgSeedData.AdminPrangyaId, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);

        var closedCycleId = Guid.NewGuid();
        using (IServiceScope scope = factory.Services.CreateScope())
        {
            OrgDbContext db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
            db.AppraisalCycles.Add(new AppraisalCycle
            {
                Id = closedCycleId,
                Name = "Closed cycle fixture",
                FiscalYear = "FY test",
                Status = CycleStatus.Closed,
                GoalSettingStart = new DateOnly(2026, 1, 1),
                GoalSettingEnd = new DateOnly(2026, 1, 31),
                MinKras = 1,
                MaxKras = 8,
                CreatedBy = OrgSeedData.AdminPrangyaId
            });
            await db.SaveChangesAsync();
        }

        HttpResponseMessage closedResponse = await client.SendAsync(Request(HttpMethod.Post,
            $"/api/org/cycles/{closedCycleId}/activate", OrgSeedData.AdminPrangyaId, AppRoles.Admin));
        closedResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await closedResponse.Content.ReadAsStringAsync()).Should().Contain("Closed cycles cannot be reactivated");
    }
}
