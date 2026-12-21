using System.Net;
using System.Net.Http.Json;

using Contracts.Security;

using FluentAssertions;

using OrgService.Contracts;
using OrgService.Data;

using Xunit;

namespace OrgService.Tests;

public class OrgPickListsAndSkillsTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private static HttpRequestMessage Request(HttpMethod method, string url, Guid actorId, string role, object? body = null)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        request.Headers.Add(InternalHeaders.UserId, actorId.ToString());
        request.Headers.Add(InternalHeaders.UserRoles, role);
        request.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", PermissionCatalog.Defaults(role)));
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return request;
    }

    [Fact]
    public async Task Designations_StartWithTenChoices_AndAdminOrManagerCanAddButEmployeeCannot()
    {
        HttpClient client = factory.CreateClient();
        var actor = Guid.NewGuid();

        List<string>? start = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/lookups/designations", actor, AppRoles.Employee)))
            .Content.ReadFromJsonAsync<List<string>>();
        start.Should().HaveCountGreaterThanOrEqualTo(10).And.Contain("Software Engineer").And.Contain("Lead Engineer");

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/lookups/designations", actor, AppRoles.Employee, new LookupNameRequest("Chief Dreamer"))))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpResponseMessage added = await client.SendAsync(Request(HttpMethod.Post, "/api/org/lookups/designations", actor, AppRoles.Manager, new LookupNameRequest("Staff Engineer")));
        added.StatusCode.Should().Be(HttpStatusCode.OK);
        (await added.Content.ReadFromJsonAsync<List<string>>()).Should().Contain("Staff Engineer");

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/lookups/designations", actor, AppRoles.Admin, new LookupNameRequest("staff engineer"))))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/lookups/unknown", actor, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Responsibilities_HaveDefaultsAndCanBeExtended()
    {
        HttpClient client = factory.CreateClient();
        var actor = Guid.NewGuid();

        HttpResponseMessage added = await client.SendAsync(Request(HttpMethod.Post, "/api/org/lookups/responsibilities", actor, AppRoles.Admin, new LookupNameRequest("Release Manager")));
        List<string>? list = await added.Content.ReadFromJsonAsync<List<string>>();
        list.Should().Contain(["Scrum Master", "Developer", "Tester", "People Manager", "Release Manager"]);
    }

    [Fact]
    public async Task Skills_AreSavedByTheEmployee_ValidatedAndVisibleOnlyToSelfAndAdmin()
    {
        HttpClient client = factory.CreateClient();
        var me = Guid.NewGuid();
        var other = Guid.NewGuid();

        HttpResponseMessage saved = await client.SendAsync(Request(HttpMethod.Put, "/api/org/me/skills", me, AppRoles.Employee,
            new SaveSkillsRequest([new SkillInput("C#", 5.5m, 4), new SkillInput("SQL", 3, 3)])));
        saved.StatusCode.Should().Be(HttpStatusCode.OK);
        (await saved.Content.ReadFromJsonAsync<List<SkillDto>>())!.Select(s => s.SkillName).Should().Equal("C#", "SQL");

        (await client.SendAsync(Request(HttpMethod.Put, "/api/org/me/skills", me, AppRoles.Employee,
            new SaveSkillsRequest([new SkillInput("Go", 1, 6)])))).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await client.SendAsync(Request(HttpMethod.Put, "/api/org/me/skills", me, AppRoles.Employee,
            new SaveSkillsRequest([new SkillInput("Go", 1, 3), new SkillInput("go", 2, 3)])))).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Replacing the list works, including re-using a name.
        HttpResponseMessage replaced = await client.SendAsync(Request(HttpMethod.Put, "/api/org/me/skills", me, AppRoles.Employee,
            new SaveSkillsRequest([new SkillInput("C#", 6, 5)])));
        (await replaced.Content.ReadFromJsonAsync<List<SkillDto>>()).Should().ContainSingle(s => s.Years == 6m && s.Rating == 5);

        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/skills/{me}", other, AppRoles.Employee))).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // The team filter list: managers and Admins only, and a stranger's team is empty.
        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/team-skills", me, AppRoles.Employee))).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        HttpResponseMessage team = await client.SendAsync(Request(HttpMethod.Get, "/api/org/team-skills", other, AppRoles.Manager));
        (await team.Content.ReadFromJsonAsync<List<TeamSkillDto>>()).Should().BeEmpty();
        HttpResponseMessage everyone = await client.SendAsync(Request(HttpMethod.Get, "/api/org/team-skills", other, AppRoles.Admin));
        everyone.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Admin_CanDeleteAPersonAndRestoreThem()
    {
        HttpClient client = factory.CreateClient();
        Guid admin = OrgSeedData.AdminPrangyaId;
        Guid person = OrgSeedData.EmpRakeshId;
        static HttpRequestMessage Delete(Guid actor, string role, Guid id, string reason) => Request(HttpMethod.Post, "/api/org/admin/trash", actor, role,
            new DeleteOrgRecordRequest("person", id, reason));

        (await client.SendAsync(Delete(person, AppRoles.Employee, admin, "Not allowed"))).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Delete(admin, AppRoles.Admin, admin, "My own record"))).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Delete(admin, AppRoles.Admin, OrgSeedData.MgrSwopnaId, "Has reports"))).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await client.SendAsync(Delete(admin, AppRoles.Admin, person, "Left the company"))).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/trash", admin, AppRoles.Admin))).Content.ReadFromJsonAsync<List<DeletedOrgRecordDto>>())
            .Should().ContainSingle(x => x.Reason == "Left the company");
        (await client.SendAsync(Request(HttpMethod.Post, $"/api/org/admin/trash/person/{person}/restore", admin, AppRoles.Admin))).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/trash", admin, AppRoles.Admin))).Content.ReadFromJsonAsync<List<DeletedOrgRecordDto>>())
            .Should().BeEmpty();
    }

    [Fact]
    public async Task Admin_CanDeleteOnlyAnEmptyProjectOrTeam()
    {
        HttpClient client = factory.CreateClient();
        Guid admin = OrgSeedData.AdminPrangyaId;
        Task<HttpResponseMessage> Delete(Guid id, string role = AppRoles.Admin) =>
            client.SendAsync(Request(HttpMethod.Delete, $"/api/org/departments/{id}", admin, role));

        DepartmentDto? added = await (await client.SendAsync(Request(HttpMethod.Post, "/api/org/departments", admin, AppRoles.Admin, new AddDepartmentRequest("Zz Scratch Team"))))
            .Content.ReadFromJsonAsync<DepartmentDto>();
        List<DepartmentDto>? all = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/departments", admin, AppRoles.Admin))).Content.ReadFromJsonAsync<List<DepartmentDto>>();
        System.Text.Json.JsonElement person = await (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{OrgSeedData.EmpRakeshId}", admin, AppRoles.Admin))).Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();

        (await Delete(added!.Id, AppRoles.Employee)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await Delete(person.GetProperty("departmentId").GetGuid())).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Delete(added.Id)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Delete(added.Id)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        all!.Should().Contain(d => d.Id == added.Id);
    }

    [Fact]
    public async Task AdminTrash_RefusesBadRequests_AndRestoresADeletedDraftCycle()
    {
        HttpClient client = factory.CreateClient();
        Guid admin = OrgSeedData.AdminPrangyaId;
        Task<HttpResponseMessage> Send(HttpMethod method, string url, object? body = null, string role = AppRoles.Admin) =>
            client.SendAsync(Request(method, url, admin, role, body));
        async Task Expect(HttpStatusCode status, HttpMethod method, string url, object? body = null, string role = AppRoles.Admin) =>
            (await Send(method, url, body, role)).StatusCode.Should().Be(status, url);

        await Expect(HttpStatusCode.Forbidden, HttpMethod.Get, "/api/org/admin/trash", role: AppRoles.Employee);
        await Expect(HttpStatusCode.BadRequest, HttpMethod.Post, "/api/org/admin/trash", new DeleteOrgRecordRequest("person", Guid.NewGuid(), "no"));
        await Expect(HttpStatusCode.NotFound, HttpMethod.Post, "/api/org/admin/trash", new DeleteOrgRecordRequest("person", Guid.NewGuid(), "Testing it"));
        await Expect(HttpStatusCode.BadRequest, HttpMethod.Post, "/api/org/admin/trash", new DeleteOrgRecordRequest("thing", Guid.NewGuid(), "Testing it"));
        await Expect(HttpStatusCode.Forbidden, HttpMethod.Post, $"/api/org/admin/trash/person/{Guid.NewGuid()}/restore", role: AppRoles.Employee);
        await Expect(HttpStatusCode.NotFound, HttpMethod.Post, $"/api/org/admin/trash/person/{Guid.NewGuid()}/restore");
        await Expect(HttpStatusCode.NotFound, HttpMethod.Post, $"/api/org/admin/trash/cycle/{Guid.NewGuid()}/restore");

        var draft = new CreateCycleRequest("Zz Scratch Cycle", "FY 2028-29", new DateOnly(2028, 4, 1), new DateOnly(2028, 4, 30), CycleType: "MidYear");
        HttpResponseMessage made = await Send(HttpMethod.Post, "/api/org/cycles", draft);
        Guid id = (await made.Content.ReadFromJsonAsync<CycleDto>())!.Id;
        await Expect(HttpStatusCode.NoContent, HttpMethod.Delete, $"/api/org/cycles/{id}?reason=Made%20by%20mistake");
        List<DeletedOrgRecordDto>? gone = await (await Send(HttpMethod.Get, "/api/org/admin/trash")).Content.ReadFromJsonAsync<List<DeletedOrgRecordDto>>();
        gone!.Should().Contain(x => x.Id == id && x.Kind == "cycle");
        await Expect(HttpStatusCode.NoContent, HttpMethod.Post, $"/api/org/admin/trash/cycle/{id}/restore");
        await Expect(HttpStatusCode.NotFound, HttpMethod.Post, $"/api/org/admin/trash/cycle/{id}/restore");
    }

    [Fact]
    public async Task CycleType_MustBeMidYearOrFinalYear()
    {
        HttpClient client = factory.CreateClient();
        var admin = Guid.NewGuid();
        var good = new CreateCycleRequest("Mid-year review 2027", "FY 2026-27", new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31), CycleType: "MidYear");
        HttpResponseMessage created = await client.SendAsync(Request(HttpMethod.Post, "/api/org/cycles", admin, AppRoles.Admin, good));
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        (await created.Content.ReadFromJsonAsync<CycleDto>())!.CycleType.Should().Be("MidYear");

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/cycles", admin, AppRoles.Admin, good with { Name = "Other", CycleType = "Quarterly" })))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Projects_CanBeAdded_AndPeopleCanBeImportedFromASheet()
    {
        HttpClient client = factory.CreateClient();
        var actor = Guid.NewGuid();

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/departments", actor, AppRoles.Employee, new AddDepartmentRequest("Secret Project"))))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        HttpResponseMessage added = await client.SendAsync(Request(HttpMethod.Post, "/api/org/departments", actor, AppRoles.Admin, new AddDepartmentRequest("Honeywell-ODC")));
        added.StatusCode.Should().Be(HttpStatusCode.Created);
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/departments", actor, AppRoles.Admin, new AddDepartmentRequest("honeywell-odc"))))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/departments", actor, AppRoles.Admin, new AddDepartmentRequest(" "))))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var rows = new List<ImportUserRow>
        {
            new("IMP-001", "Imp Manager", "imp.manager@example.com", "Engineering Manager", "Honeywell-ODC", null, "Manager", "People Manager", new DateOnly(2024, 6, 3), "Run the team"),
            new("IMP-002", "Imp Employee", "imp.employee@example.com", "Software Engineer", "New Import Team", "IMP-001", null, null, null, "Build UI\nReview code"),
            new("IMP-003", "No Manager", "imp.nomanager@example.com", "Software Engineer", "Honeywell-ODC", null, "Employee", null, null, null),
            new("IMP-002", "Duplicate", "dup@example.com", "Software Engineer", "Honeywell-ODC", "IMP-001", "Employee", null, null, null),
            new("IMP-004", "Bad Manager", "imp.bad@example.com", "Software Engineer", "Honeywell-ODC", "NOPE-1", "Employee", null, null, null),
        };
        HttpResponseMessage denied = await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/users/import", actor, AppRoles.Employee, new ImportUsersRequest(rows)));
        denied.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpResponseMessage ok = await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/users/import", actor, AppRoles.Admin, new ImportUsersRequest(rows)));
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        ImportUsersResult? result = await ok.Content.ReadFromJsonAsync<ImportUsersResult>();
        result!.Created.Should().Be(2);
        result.Errors.Select(e => e.Row).Should().Equal(4, 5, 6);

        List<EmployeeSummaryDto>? people = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/users", actor, AppRoles.Admin)))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        EmployeeSummaryDto employee = people!.Single(p => p.EmployeeCode == "IMP-002");
        employee.DepartmentName.Should().Be("New Import Team");
        employee.L1ManagerName.Should().Be("Imp Manager");
        employee.KeyResponsibilities.Should().Contain("Review code");

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/users/import", actor, AppRoles.Admin, new ImportUsersRequest([]))))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Import_HandlesTwoHundredPeopleInOneFile()
    {
        HttpClient client = factory.CreateClient();
        var actor = Guid.NewGuid();
        var rows = new List<ImportUserRow>();
        for (int m = 1; m <= 10; m++)
        {
            rows.Add(new($"SCL-M{m:00}", $"Scale Manager {m}", $"scale.m{m}@example.com", "Engineering Manager", $"Scale Team {m}", null, "Manager", null, null, null));
        }

        for (int e = 1; e <= 190; e++)
        {
            int team = ((e - 1) % 10) + 1;
            rows.Add(new($"SCL-E{e:000}", $"Scale Employee {e}", $"scale.e{e}@example.com", "Software Engineer", $"Scale Team {team}", $"SCL-M{team:00}", "Employee", null, null, null));
        }

        var watch = System.Diagnostics.Stopwatch.StartNew();
        HttpResponseMessage response = await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/users/import", actor, AppRoles.Admin, new ImportUsersRequest(rows)));
        watch.Stop();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        ImportUsersResult? result = await response.Content.ReadFromJsonAsync<ImportUsersResult>();
        result!.Created.Should().Be(200);
        result.Errors.Should().BeEmpty();
        watch.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(15));

        List<EmployeeSummaryDto>? people = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/users", actor, AppRoles.Admin)))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        people!.Count(p => p.EmployeeCode.StartsWith("SCL-")).Should().Be(200);
    }

    [Fact]
    public async Task PersonDetails_AreVisibleToSelfAdminAndTheirManagerOnly()
    {
        HttpClient client = factory.CreateClient();
        var admin = Guid.NewGuid();
        List<EmployeeSummaryDto>? people = await (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/users", admin, AppRoles.Admin)))
            .Content.ReadFromJsonAsync<List<EmployeeSummaryDto>>();
        EmployeeSummaryDto report = people!.First(p => p.L1ManagerId.HasValue);

        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{report.Id}", report.Id, AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{report.Id}", admin, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{report.Id}", report.L1ManagerId!.Value, AppRoles.Manager)))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{report.Id}", Guid.NewGuid(), AppRoles.Employee)))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Request(HttpMethod.Get, $"/api/org/people/{Guid.NewGuid()}", admin, AppRoles.Admin)))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
