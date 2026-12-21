using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Directory;
using OrgService.Domain;

namespace OrgService.Tests;

public class DirectorySyncTests
{
    private const string CeoId = "00000000-0000-0000-0000-0000000000a1";
    private const string DirectorId = "00000000-0000-0000-0000-0000000000b2";
    private const string EngineerId = "00000000-0000-0000-0000-0000000000c3";

    private static readonly DirectorySyncOptions Settings = new()
    {
        Enabled = true,
        TenantId = "11111111-1111-1111-1111-111111111111",
        ClientId = "22222222-2222-2222-2222-222222222222",
        ClientSecret = "secret",
        AllowedEmailDomains = ["andortech.com"]
    };

    private static OrgDbContext NewDb() => new(new DbContextOptionsBuilder<OrgDbContext>()
        .UseInMemoryDatabase($"directory_sync_{Guid.NewGuid():N}")
        .Options);

    private static DirectoryUser User(
        string id,
        string name,
        string email,
        string? managerId,
        string? department = "Engineering",
        string? title = "Engineer",
        string? employeeId = null,
        bool enabled = true) =>
        new(id, name, email, null, title, department, employeeId, enabled, managerId);

    private static List<DirectoryUser> Company() =>
    [
        User(CeoId, "Asha CEO", "asha@andortech.com", null, "Leadership", "CEO", "E-001"),
        User(DirectorId, "Dev Director", "dev@andortech.com", CeoId, "Engineering", "Director", "E-002"),
        User(EngineerId, "Ira Engineer", "ira@andortech.com", DirectorId, "Engineering", "Engineer", "E-003"),
        User("00000000-0000-0000-0000-0000000000d4", "Guest", "guest@partner.com", CeoId),
        User("00000000-0000-0000-0000-0000000000e5", "No Mail", string.Empty, CeoId)
    ];

    private static DirectorySyncService Service(OrgDbContext db, IDirectoryProvider provider) =>
        new(db, provider, Options.Create(Settings), NullLogger<DirectorySyncService>.Instance);

    [Fact]
    public async Task ASecondSyncKeepsKnownValues_DisablesLeavers_AndBringsThemBack()
    {
        await using OrgDbContext db = NewDb();
        Task<DirectorySyncReport> Apply(List<DirectoryUser> users) => Service(db, new FakeDirectory(users))
            .RunAsync(DirectorySyncModes.Apply, true, Guid.NewGuid(), CancellationToken.None);
        await Apply(Company());

        // Blank values keep what is already known; a department with no letters still gets a code.
        List<DirectoryUser> blanks = Company();
        blanks[1] = User(DirectorId, " ", "dev@andortech.com", CeoId, null, null);
        blanks[2] = User(EngineerId, "Ira Engineer", "ira@andortech.com", DirectorId, "!!!", "Engineer", "E-003", enabled: false);
        (await Apply(blanks)).Status.Should().Be(DirectorySyncStatuses.Applied);
        Employee director = await db.Employees.SingleAsync(e => e.Email == "dev@andortech.com");
        director.FullName.Should().Be("Dev Director");
        director.Designation.Should().Be("Director");
        (await db.Employees.SingleAsync(e => e.Email == "ira@andortech.com")).IsActive.Should().BeFalse();

        List<DirectoryUser> back = Company();
        back[2] = User(EngineerId, "Ira Engineer", "ira@andortech.com", CeoId, "!!!", "Lead", "E-009");
        (await Apply(back)).Status.Should().Be(DirectorySyncStatuses.Applied);
        (await db.Employees.SingleAsync(e => e.Email == "ira@andortech.com")).IsActive.Should().BeTrue();

        (await Apply([.. back.Take(2)])).Status.Should().Be(DirectorySyncStatuses.Applied);
        (await db.Employees.SingleAsync(e => e.Email == "ira@andortech.com")).IsActive.Should().BeFalse();
    }

    [Fact]
    public async Task DryRunReportsChangesButWritesOnlyTheRunRecord()
    {
        await using OrgDbContext db = NewDb();
        DirectorySyncReport report = await Service(db, new FakeDirectory(Company()))
            .RunAsync(DirectorySyncModes.DryRun, false, Guid.NewGuid(), CancellationToken.None);

        report.Status.Should().Be(DirectorySyncStatuses.Previewed);
        report.Created.Should().Be(3);
        report.Skipped.Should().Be(2, "outside-domain and mailbox-less accounts are skipped");
        report.Issues.Should().ContainSingle(i => i.Issue == DirectorySyncService.NoManagerIssue);
        (await db.Employees.CountAsync()).Should().Be(0);
        (await db.DirectorySyncRuns.SingleAsync()).Status.Should().Be(DirectorySyncStatuses.Previewed);
    }

    [Fact]
    public async Task ApplyCreatesHierarchyDerivesL2AndInfersManagersThenIsIdempotent()
    {
        await using OrgDbContext db = NewDb();
        DirectorySyncService sync = Service(db, new FakeDirectory(Company()));

        DirectorySyncReport first = await sync.RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);

        first.Status.Should().Be(DirectorySyncStatuses.Applied);
        List<Employee> people = await db.Employees.Include(e => e.Department).ToListAsync();
        Employee ceo = people.Single(p => p.EntraObjectId == CeoId);
        Employee director = people.Single(p => p.EntraObjectId == DirectorId);
        Employee engineer = people.Single(p => p.EntraObjectId == EngineerId);
        engineer.L1ManagerId.Should().Be(director.Id);
        engineer.L2ManagerId.Should().Be(ceo.Id, "L2 is the manager's manager");
        director.Role.Should().Be("Manager", "people with direct reports become Managers");
        engineer.Role.Should().Be("Employee");
        engineer.EmployeeCode.Should().Be("E-003");
        engineer.DirectorySource.Should().Be(DirectorySources.Entra);
        engineer.Department!.Name.Should().Be("Engineering");
        (await db.Departments.CountAsync()).Should().Be(2);

        db.ChangeTracker.Clear();
        DirectorySyncReport second = await sync.RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);
        second.Changes.Should().BeEmpty("nothing changed in the directory");
        (await db.Employees.CountAsync()).Should().Be(3);
    }

    [Fact]
    public async Task ApplyLinksExistingManualEmployeeByEmailAndDeactivatesLeavers()
    {
        await using OrgDbContext db = NewDb();
        var department = new Department { Id = Guid.NewGuid(), Name = "Engineering", Code = "ENG" };
        var manual = new Employee
        {
            Id = Guid.NewGuid(),
            EmployeeCode = "EMP-9",
            FullName = "Ira Old Name",
            Email = "IRA@andortech.com",
            Designation = "Engineer",
            DepartmentId = department.Id,
            Role = "Admin"
        };
        var contractor = new Employee
        {
            Id = Guid.NewGuid(),
            EmployeeCode = "CON-1",
            FullName = "Contractor",
            Email = "c@vendor.com",
            Designation = "Consultant",
            DepartmentId = department.Id
        };
        db.Departments.Add(department);
        db.Employees.AddRange(manual, contractor);
        await db.SaveChangesAsync();

        await Service(db, new FakeDirectory(Company())).RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);
        db.ChangeTracker.Clear();
        Employee linked = await db.Employees.SingleAsync(e => e.Id == manual.Id);
        linked.EntraObjectId.Should().Be(EngineerId);
        linked.FullName.Should().Be("Ira Engineer");
        linked.Role.Should().Be("Admin", "existing roles are kept; the Admin Portal owns roles");

        // The engineer leaves: account disabled in Entra.
        List<DirectoryUser> afterLeaving = Company();
        afterLeaving[2] = afterLeaving[2] with { AccountEnabled = false };
        DirectorySyncReport report = await Service(db, new FakeDirectory(afterLeaving))
            .RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);

        report.Changes.Should().ContainSingle(c => c.Action == "Deactivate" && c.Details.Contains("Account disabled in the directory"));
        db.ChangeTracker.Clear();
        (await db.Employees.SingleAsync(e => e.Id == manual.Id)).IsActive.Should().BeFalse();
        (await db.Employees.SingleAsync(e => e.Id == contractor.Id)).IsActive.Should().BeTrue("manual records are never touched");
    }

    [Fact]
    public async Task ApplyIsBlockedByMissingManagersUnlessAllowed()
    {
        List<DirectoryUser> users = [User(EngineerId, "Ira", "ira@andortech.com", "00000000-0000-0000-0000-00000000ffff")];
        await using OrgDbContext db = NewDb();

        DirectorySyncReport blocked = await Service(db, new FakeDirectory(users))
            .RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);
        blocked.Status.Should().Be(DirectorySyncStatuses.Blocked);
        blocked.MissingManagers.Should().Be(1);
        (await db.Employees.CountAsync()).Should().Be(0);

        DirectorySyncReport allowed = await Service(db, new FakeDirectory(users))
            .RunAsync(DirectorySyncModes.Apply, true, null, CancellationToken.None);
        allowed.Status.Should().Be(DirectorySyncStatuses.Applied);
        (await db.Employees.SingleAsync()).L1ManagerId.Should().BeNull();
    }

    [Fact]
    public async Task DirectoryFailureIsRecordedAsFailedRun()
    {
        await using OrgDbContext db = NewDb();
        DirectorySyncReport report = await Service(db, new FakeDirectory([], new HttpRequestException("boom")))
            .RunAsync(DirectorySyncModes.Apply, false, null, CancellationToken.None);

        report.Status.Should().Be(DirectorySyncStatuses.Failed);
        report.Error.Should().Be("boom");
        (await db.DirectorySyncRuns.SingleAsync()).Status.Should().Be(DirectorySyncStatuses.Failed);
    }

    [Fact]
    public void PlanSkipsDuplicatesAndEmailsLinkedToAnotherAccountAndGeneratesCodes()
    {
        var departments = new List<Department>();
        var linkedElsewhere = new Employee
        {
            Id = Guid.NewGuid(),
            EmployeeCode = "E-001",
            FullName = "Taken",
            Email = "taken@andortech.com",
            Designation = "x",
            EntraObjectId = "00000000-0000-0000-0000-000000000999"
        };
        List<DirectoryUser> users =
        [
            User(CeoId, "Asha", "asha@andortech.com", null, employeeId: "E-001"),
            User(DirectorId, "Dup", "ASHA@andortech.com", CeoId),
            User(EngineerId, "Other", "taken@andortech.com", CeoId),
            User("00000000-0000-0000-0000-0000000000f6", "Disabled newcomer", "new@andortech.com", CeoId, enabled: false)
        ];

        DirectorySyncService.SyncPlan plan = DirectorySyncService.BuildPlan(users, [linkedElsewhere], departments, Settings);

        plan.Creates.Should().ContainSingle();
        plan.Creates[0].EmployeeCode.Should().StartWith("ENT-", "E-001 is already used by someone else");
        plan.Issues.Select(i => i.Issue).Should().Contain(i => i.StartsWith("Duplicate"))
            .And.Contain(i => i.StartsWith("Email already linked"));
        plan.Deactivations.Should().BeEmpty("disabled newcomers are simply not created");
    }

    [Fact]
    public async Task SchedulerDoesNothingWhenDisabledAndRunOnceSwallowsErrors()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddScoped(_ => NewDb());
        services.AddScoped<IDirectoryProvider>(_ => new FakeDirectory([], new InvalidOperationException("not configured")));
        services.AddSingleton(Options.Create(Settings));
        services.AddScoped<DirectorySyncService>();
        await using ServiceProvider provider = services.BuildServiceProvider();

        var disabled = new DirectorySyncScheduler(
            provider.GetRequiredService<IServiceScopeFactory>(),
            Options.Create(new DirectorySyncOptions()),
            NullLogger<DirectorySyncScheduler>.Instance);
        await disabled.StartAsync(CancellationToken.None);
        await disabled.StopAsync(CancellationToken.None);

        var scheduler = new DirectorySyncScheduler(
            provider.GetRequiredService<IServiceScopeFactory>(),
            Options.Create(Settings),
            NullLogger<DirectorySyncScheduler>.Instance);
        Func<Task> run = () => scheduler.RunOnceAsync(CancellationToken.None);
        await run.Should().NotThrowAsync();
    }

    [Fact]
    public void OptionsRequireTenantClientSecretAndDomain()
    {
        new DirectorySyncOptions().IsConfigured.Should().BeFalse();
        Settings.IsConfigured.Should().BeTrue();
    }

    private sealed class FakeDirectory(IReadOnlyList<DirectoryUser> users, Exception? error = null) : IDirectoryProvider
    {
        public Task<IReadOnlyList<DirectoryUser>> GetUsersAsync(CancellationToken ct) =>
            error is null ? Task.FromResult(users) : Task.FromException<IReadOnlyList<DirectoryUser>>(error);
    }
}

public class GraphDirectoryProviderTests
{
    private static readonly DirectorySyncOptions Settings = new()
    {
        TenantId = "11111111-1111-1111-1111-111111111111",
        ClientId = "22222222-2222-2222-2222-222222222222",
        ClientSecret = "secret",
        AllowedEmailDomains = ["andortech.com"],
        AuthorityHost = "https://login.test",
        GraphBaseUrl = "https://graph.test/v1.0"
    };

    [Fact]
    public async Task ReadsAllPagesWithManagersUsingAnAppOnlyToken()
    {
        var handler = new GraphHandler(
        [
            """{"value":[{"id":"a1","displayName":"Asha","mail":"asha@andortech.com","accountEnabled":true}],"@odata.nextLink":"https://graph.test/v1.0/users?page=2"}""",
            """{"value":[{"id":"b2","displayName":"Dev","userPrincipalName":"dev@andortech.com","jobTitle":"Director","department":"Engineering","employeeId":"E-2","accountEnabled":false,"manager":{"id":"a1"}},{"displayName":"no id"}]}"""
        ]);
        var provider = new GraphDirectoryProvider(new HttpClient(handler), Options.Create(Settings));

        IReadOnlyList<DirectoryUser> users = await provider.GetUsersAsync(CancellationToken.None);

        users.Should().HaveCount(2);
        users[1].Should().Be(new DirectoryUser("b2", "Dev", null, "dev@andortech.com", "Director", "Engineering", "E-2", false, "a1"));
        handler.TokenForm.Should().Contain("grant_type=client_credentials").And.Contain("client_id=22222222");
        handler.TokenUrl.Should().Be("https://login.test/11111111-1111-1111-1111-111111111111/oauth2/v2.0/token");
        handler.GraphAuthHeaders.Should().AllBe("Bearer token-1");
        handler.GraphUrls[0].Should().Contain("$expand=manager($select=id)");
    }

    [Fact]
    public async Task RejectsNextPageOutsideGraphAndHttpFailuresAndMissingConfiguration()
    {
        var outside = new GraphDirectoryProvider(
            new HttpClient(new GraphHandler(["""{"value":[],"@odata.nextLink":"https://evil.test/users"}"""])),
            Options.Create(Settings));
        await outside.Invoking(p => p.GetUsersAsync(CancellationToken.None))
            .Should().ThrowAsync<InvalidOperationException>().WithMessage("*outside*");

        var failing = new GraphDirectoryProvider(new HttpClient(new GraphHandler(graphStatus: HttpStatusCode.Forbidden)), Options.Create(Settings));
        await failing.Invoking(p => p.GetUsersAsync(CancellationToken.None))
            .Should().ThrowAsync<HttpRequestException>().WithMessage("*403*");

        var badToken = new GraphDirectoryProvider(new HttpClient(new GraphHandler(tokenStatus: HttpStatusCode.Unauthorized)), Options.Create(Settings));
        await badToken.Invoking(p => p.GetUsersAsync(CancellationToken.None))
            .Should().ThrowAsync<HttpRequestException>().WithMessage("*401*");

        var noToken = new GraphDirectoryProvider(new HttpClient(new GraphHandler(tokenBody: "{}")), Options.Create(Settings));
        await noToken.Invoking(p => p.GetUsersAsync(CancellationToken.None))
            .Should().ThrowAsync<InvalidOperationException>().WithMessage("*no access token*");

        var unconfigured = new GraphDirectoryProvider(new HttpClient(new GraphHandler()), Options.Create(new DirectorySyncOptions()));
        await unconfigured.Invoking(p => p.GetUsersAsync(CancellationToken.None))
            .Should().ThrowAsync<InvalidOperationException>().WithMessage("*not configured*");
    }

    private sealed class GraphHandler(
        string[]? pages = null,
        HttpStatusCode tokenStatus = HttpStatusCode.OK,
        HttpStatusCode graphStatus = HttpStatusCode.OK,
        string tokenBody = """{"access_token":"token-1"}""") : HttpMessageHandler
    {
        private readonly string[] _pages = pages ?? ["""{"value":[]}"""];
        private int _page;

        public string? TokenUrl { get; private set; }
        public string TokenForm { get; private set; } = string.Empty;
        public List<string> GraphUrls { get; } = [];
        public List<string?> GraphAuthHeaders { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string url = request.RequestUri!.ToString();
            if (request.Method == HttpMethod.Post)
            {
                TokenUrl = url;
                TokenForm = await request.Content!.ReadAsStringAsync(cancellationToken);
                return new HttpResponseMessage(tokenStatus) { Content = new StringContent(tokenBody, Encoding.UTF8, "application/json") };
            }

            GraphUrls.Add(url);
            GraphAuthHeaders.Add(request.Headers.Authorization?.ToString());
            string body = _pages[Math.Min(_page++, _pages.Length - 1)];
            return new HttpResponseMessage(graphStatus) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        }
    }
}

public class DirectorySyncEndpointTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private static HttpRequestMessage Request(HttpMethod method, string url, string role, object? body = null)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        request.Headers.Add(InternalHeaders.UserId, Guid.NewGuid().ToString());
        request.Headers.Add(InternalHeaders.UserRoles, role);
        request.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", (role).Split(',').SelectMany(PermissionCatalog.Defaults).Distinct()));
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return request;
    }

    [Fact]
    public async Task OnlyAdminsCanUseSyncAndItStaysOffUntilConfigured()
    {
        HttpClient client = factory.CreateClient();

        (await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/directory-sync", AppRoles.Manager)))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Employee, new RunDirectorySyncRequest("DryRun"))))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        HttpResponseMessage status = await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/directory-sync", AppRoles.Admin));
        status.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement json = await status.Content.ReadFromJsonAsync<JsonElement>();
        json.GetProperty("enabled").GetBoolean().Should().BeFalse();

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("Delete"))))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("DryRun"))))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task EnabledSyncRunsPreviewAppliesAndReportsBlockedAndFailedRuns()
    {
        var directory = new SwitchableDirectory();
        await using WebApplicationFactoryWithSync enabled = new(directory);
        HttpClient client = enabled.CreateClient();

        directory.Users =
        [
            new DirectoryUser("00000000-0000-0000-0000-00000000aaa1", "Maya Lead", null, "maya@andortech.com", "Lead", "Platform", null, true, null),
            new DirectoryUser("00000000-0000-0000-0000-00000000aaa2", "Om Dev", "om@andortech.com", null, "Dev", "Platform", null, true, "00000000-0000-0000-0000-00000000aaa1")
        ];
        HttpResponseMessage preview = await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("DryRun")));
        preview.StatusCode.Should().Be(HttpStatusCode.OK);
        (await preview.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("created").GetInt32().Should().Be(2);

        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("Apply"))))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        directory.Users = [directory.Users[1] with { ManagerObjectId = "00000000-0000-0000-0000-00000000ffff" }, directory.Users[0]];
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("Apply"))))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);

        directory.Error = new HttpRequestException("graph down");
        (await client.SendAsync(Request(HttpMethod.Post, "/api/org/admin/directory-sync/runs", AppRoles.Admin, new RunDirectorySyncRequest("DryRun"))))
            .StatusCode.Should().Be(HttpStatusCode.BadGateway);

        HttpResponseMessage status = await client.SendAsync(Request(HttpMethod.Get, "/api/org/admin/directory-sync", AppRoles.Admin));
        JsonElement json = await status.Content.ReadFromJsonAsync<JsonElement>();
        json.GetProperty("syncedEmployees").GetInt32().Should().Be(2);
        json.GetProperty("runs").GetArrayLength().Should().Be(4);
    }

    [Fact]
    public async Task InternalEntraLookupLinksByEmailOnceThenMatchesByObjectId()
    {
        await using WebApplicationFactoryWithSync app = new(new SwitchableDirectory());
        HttpClient client = app.CreateClient();
        string email;
        using (IServiceScope scope = app.Services.CreateScope())
        {
            OrgDbContext db = scope.ServiceProvider.GetRequiredService<OrgDbContext>();
            var department = new Department { Id = Guid.NewGuid(), Name = "Ops", Code = $"OPS{Guid.NewGuid():N}"[..10] };
            email = $"neha.{Guid.NewGuid():N}@andortech.com";
            db.Departments.Add(department);
            db.Employees.Add(new Employee
            {
                Id = Guid.NewGuid(),
                EmployeeCode = $"T-{Guid.NewGuid():N}"[..12],
                FullName = "Neha",
                Email = email,
                Designation = "Ops",
                DepartmentId = department.Id,
                Role = "Employee"
            });
            await db.SaveChangesAsync();
        }

        const string objectId = "33333333-3333-3333-3333-333333333333";
        static HttpRequestMessage Lookup(string url)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
            return request;
        }

        (await client.SendAsync(Lookup("/internal/users/by-entra-id?objectId=not-a-guid"))).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await client.SendAsync(Lookup($"/internal/users/by-entra-id?objectId={objectId}"))).StatusCode.Should().Be(HttpStatusCode.NotFound);

        HttpResponseMessage linked = await client.SendAsync(Lookup($"/internal/users/by-entra-id?objectId={objectId}&email={Uri.EscapeDataString(email.ToUpperInvariant())}"));
        linked.StatusCode.Should().Be(HttpStatusCode.OK);
        (await linked.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("email").GetString().Should().Be(email);

        HttpResponseMessage byId = await client.SendAsync(Lookup($"/internal/users/by-entra-id?objectId={objectId}"));
        byId.StatusCode.Should().Be(HttpStatusCode.OK, "the object ID was stored on first sign-in");
    }

    private sealed class SwitchableDirectory : IDirectoryProvider
    {
        public List<DirectoryUser> Users { get; set; } = [];
        public Exception? Error { get; set; }

        public Task<IReadOnlyList<DirectoryUser>> GetUsersAsync(CancellationToken ct) =>
            Error is null ? Task.FromResult<IReadOnlyList<DirectoryUser>>(Users) : Task.FromException<IReadOnlyList<DirectoryUser>>(Error);
    }

    private sealed class WebApplicationFactoryWithSync(IDirectoryProvider directory) : OrgApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("DirectorySync:Enabled", "true");
            builder.UseSetting("DirectorySync:TenantId", "11111111-1111-1111-1111-111111111111");
            builder.UseSetting("DirectorySync:ClientId", "22222222-2222-2222-2222-222222222222");
            builder.UseSetting("DirectorySync:ClientSecret", "secret");
            builder.UseSetting("DirectorySync:AllowedEmailDomains:0", "andortech.com");
            builder.ConfigureTestServices(services => services.AddSingleton(directory));
        }
    }
}
