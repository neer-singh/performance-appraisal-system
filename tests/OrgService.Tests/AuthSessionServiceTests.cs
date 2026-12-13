using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;

using Npgsql;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;
using OrgService.Services;

namespace OrgService.Tests;

public class AuthSessionServiceTests
{
    private static OrgDbContext NewDb() => new(new DbContextOptionsBuilder<OrgDbContext>()
        .UseInMemoryDatabase($"auth_sessions_{Guid.NewGuid():N}")
        .Options);

    private static Employee AddEmployee(OrgDbContext db, string email, bool active = true, string role = "Manager")
    {
        var employee = new Employee
        {
            Id = Guid.NewGuid(),
            EmployeeCode = $"EMP-{Random.Shared.Next(1000, 9999)}",
            FullName = "Kavita Rao",
            Email = email,
            Designation = "Eng. Manager",
            DepartmentId = Guid.NewGuid(),
            Role = role,
            IsActive = active
        };
        db.Employees.Add(employee);
        db.SaveChanges();
        return employee;
    }

    [Fact]
    public async Task IssueNormalisesIdentityClampsTimeoutsAndStoresOnlyTheTokenHash()
    {
        await using OrgDbContext db = NewDb();
        var service = new AuthSessionService(db);

        IssuedAuthSessionDto issued = await service.IssueAsync(
            new IssueAuthSessionRequest(Guid.NewGuid(), "  Kavita@AndorTech.com ", " Kavita Rao ", " Manager ", 9999, 1),
            CancellationToken.None);

        issued.Email.Should().Be("kavita@andortech.com");
        issued.FullName.Should().Be("Kavita Rao");
        issued.Role.Should().Be("Manager");
        issued.IdleExpiresAtUtc.Should().Be(issued.AbsoluteExpiresAtUtc, "idle expiry never exceeds the absolute limit");
        AuthSession stored = await db.AuthSessions.SingleAsync();
        stored.RefreshTokenHash.Should().Be(AuthSessionService.HashRefreshToken(issued.RefreshToken));
        stored.RefreshTokenHash.Should().NotBe(issued.RefreshToken);
        (await service.IsSessionActiveAsync(issued.SessionId, CancellationToken.None)).Should().BeTrue();
        (await service.IsSessionActiveAsync(Guid.NewGuid(), CancellationToken.None)).Should().BeFalse();
    }

    [Fact]
    public async Task RotateIssuesANewTokenSyncsTheLiveRoleAndRevokesThePrevious()
    {
        await using OrgDbContext db = NewDb();
        Employee employee = AddEmployee(db, "kavita@andortech.com", role: "Admin");
        var service = new AuthSessionService(db);
        IssuedAuthSessionDto issued = await service.IssueAsync(
            new IssueAuthSessionRequest(employee.Id, employee.Email, "Old Name", "Manager"), CancellationToken.None);

        (bool ok, string? error, IssuedAuthSessionDto? rotated) = await service.RotateAsync(
            new RotateAuthSessionRequest($" {issued.RefreshToken} ", 30), CancellationToken.None);

        ok.Should().BeTrue();
        error.Should().BeNull();
        rotated!.RefreshToken.Should().NotBe(issued.RefreshToken);
        rotated.Role.Should().Be("Admin");
        rotated.FullName.Should().Be("Kavita Rao");
        rotated.AbsoluteExpiresAtUtc.Should().Be(issued.AbsoluteExpiresAtUtc);
        (await service.IsSessionActiveAsync(issued.SessionId, CancellationToken.None)).Should().BeFalse();
        (await service.IsSessionActiveAsync(rotated.SessionId, CancellationToken.None)).Should().BeTrue();
        (await db.AuthSessions.SingleAsync(s => s.Id == issued.SessionId)).RevocationReason.Should().Be("Rotated");
    }

    [Fact]
    public async Task ReusingARotatedTokenRevokesTheWholeFamily()
    {
        await using OrgDbContext db = NewDb();
        Employee employee = AddEmployee(db, "kavita@andortech.com");
        var service = new AuthSessionService(db);
        IssuedAuthSessionDto issued = await service.IssueAsync(
            new IssueAuthSessionRequest(employee.Id, employee.Email, employee.FullName, employee.Role), CancellationToken.None);
        (_, _, IssuedAuthSessionDto? rotated) = await service.RotateAsync(
            new RotateAuthSessionRequest(issued.RefreshToken), CancellationToken.None);

        (bool ok, string? error, IssuedAuthSessionDto? replay) = await service.RotateAsync(
            new RotateAuthSessionRequest(issued.RefreshToken), CancellationToken.None);

        ok.Should().BeFalse();
        replay.Should().BeNull();
        error.Should().Contain("reuse detected");
        (await service.IsSessionActiveAsync(rotated!.SessionId, CancellationToken.None)).Should().BeFalse();
        (await db.AuthSessions.SingleAsync(s => s.Id == rotated.SessionId)).RevocationReason.Should().Be("RefreshTokenReplay");

        (bool againOk, _, _) = await service.RotateAsync(new RotateAuthSessionRequest(issued.RefreshToken), CancellationToken.None);
        againOk.Should().BeFalse("a fully revoked family stays revoked");
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-a-known-token")]
    public async Task RotateRejectsMissingOrUnknownTokens(string token)
    {
        await using OrgDbContext db = NewDb();
        (bool ok, string? error, _) = await new AuthSessionService(db).RotateAsync(
            new RotateAuthSessionRequest(token), CancellationToken.None);

        ok.Should().BeFalse();
        error.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task RotateRevokesTimedOutSessionsAndDeactivatedAccounts()
    {
        await using OrgDbContext db = NewDb();
        Employee active = AddEmployee(db, "active@andortech.com");
        Employee inactive = AddEmployee(db, "gone@andortech.com", active: false);
        var service = new AuthSessionService(db);

        IssuedAuthSessionDto timedOut = await service.IssueAsync(
            new IssueAuthSessionRequest(active.Id, active.Email, active.FullName, active.Role), CancellationToken.None);
        AuthSession row = await db.AuthSessions.SingleAsync(s => s.Id == timedOut.SessionId);
        row.IdleExpiresAtUtc = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();
        (bool expiredOk, string? expiredError, _) = await service.RotateAsync(
            new RotateAuthSessionRequest(timedOut.RefreshToken), CancellationToken.None);
        expiredOk.Should().BeFalse();
        expiredError.Should().Contain("timeout");
        row.RevocationReason.Should().Be("SessionTimedOut");
        (await service.IsSessionActiveAsync(timedOut.SessionId, CancellationToken.None)).Should().BeFalse();

        IssuedAuthSessionDto deactivated = await service.IssueAsync(
            new IssueAuthSessionRequest(inactive.Id, inactive.Email, inactive.FullName, inactive.Role), CancellationToken.None);
        (bool goneOk, string? goneError, _) = await service.RotateAsync(
            new RotateAuthSessionRequest(deactivated.RefreshToken), CancellationToken.None);
        goneOk.Should().BeFalse();
        goneError.Should().Contain("no longer active");
    }

    [Fact]
    public async Task RotatePromotesAPendingSessionOnceTheEmailIsApproved()
    {
        await using OrgDbContext db = NewDb();
        var service = new AuthSessionService(db);
        IssuedAuthSessionDto pending = await service.IssueAsync(
            new IssueAuthSessionRequest(Guid.Empty, "new.hire@andortech.com", "New Hire", AppRoles.Pending), CancellationToken.None);

        (_, _, IssuedAuthSessionDto? stillPending) = await service.RotateAsync(
            new RotateAuthSessionRequest(pending.RefreshToken), CancellationToken.None);
        stillPending!.Role.Should().Be(AppRoles.Pending);
        stillPending.UserId.Should().Be(Guid.Empty);

        Employee approved = AddEmployee(db, "New.Hire@AndorTech.com", role: "Employee");
        (_, _, IssuedAuthSessionDto? promoted) = await service.RotateAsync(
            new RotateAuthSessionRequest(stillPending.RefreshToken), CancellationToken.None);

        promoted!.UserId.Should().Be(approved.Id);
        promoted.Role.Should().Be("Employee");
    }

    [Fact]
    public async Task RevokeTargetsASessionFamilyByIdOrRefreshTokenOrAllUserSessions()
    {
        await using OrgDbContext db = NewDb();
        Employee employee = AddEmployee(db, "kavita@andortech.com");
        var service = new AuthSessionService(db);
        var request = new IssueAuthSessionRequest(employee.Id, employee.Email, employee.FullName, employee.Role);
        IssuedAuthSessionDto byId = await service.IssueAsync(request, CancellationToken.None);
        IssuedAuthSessionDto byToken = await service.IssueAsync(request, CancellationToken.None);
        IssuedAuthSessionDto other = await service.IssueAsync(request, CancellationToken.None);
        IssuedAuthSessionDto otherDevice = await service.IssueAsync(
            request with { UserId = Guid.Empty }, CancellationToken.None);

        (await service.RevokeAsync(new RevokeAuthSessionRequest(Guid.NewGuid(), null), CancellationToken.None))
            .RevokedSessionIds.Should().BeEmpty();

        RevokedSessionsDto first = await service.RevokeAsync(
            new RevokeAuthSessionRequest(byId.SessionId, null, Reason: "  "), CancellationToken.None);
        first.RevokedSessionIds.Should().Equal(byId.SessionId);
        (await db.AuthSessions.SingleAsync(s => s.Id == byId.SessionId)).RevocationReason.Should().Be("UserLogout");

        (await service.RevokeAsync(new RevokeAuthSessionRequest(null, byToken.RefreshToken, Reason: "Manual"), CancellationToken.None))
            .RevokedSessionIds.Should().Equal(byToken.SessionId);

        RevokedSessionsDto all = await service.RevokeAsync(
            new RevokeAuthSessionRequest(null, null, true, employee.Id, "KAVITA@andortech.com", "LogoutAll"), CancellationToken.None);
        all.RevokedSessionIds.Should().BeEquivalentTo([other.SessionId, otherDevice.SessionId]);

        (await service.RevokeAsync(new RevokeAuthSessionRequest(null, null, true, Guid.Empty, null), CancellationToken.None))
            .RevokedSessionIds.Should().BeEmpty();
    }

    [Fact]
    public void RefreshTokensAreUrlSafeAndHashedDeterministically()
    {
        string token = AuthSessionService.GenerateRefreshToken();

        token.Should().MatchRegex("^[A-Za-z0-9_-]{40,}$");
        AuthSessionService.GenerateRefreshToken().Should().NotBe(token);
        AuthSessionService.HashRefreshToken(token).Should().Be(AuthSessionService.HashRefreshToken(token)).And.HaveLength(64);
    }

    [Fact]
    public void EmailAndCodeLookupsTranslateToSqlOnPostgres()
    {
        // Regression guard: string.Equals(..., StringComparison) cannot be translated by Npgsql and threw at runtime.
        using var db = new OrgDbContext(new DbContextOptionsBuilder<OrgDbContext>()
            .UseNpgsql(new NpgsqlDataSourceBuilder("Host=localhost;Database=org").Build())
            .Options);
        const string email = "kavita@andortech.com";
        const string code = "EMP-001";

        string sql = db.Employees.Where(e => e.IsActive && e.Email.ToLower() == email && e.EmployeeCode.ToUpper() == code)
            .ToQueryString();

        sql.Should().Contain("lower(e.\"Email\")").And.Contain("upper(e.\"EmployeeCode\")");
    }
}

public class AuthSessionEndpointTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    private static HttpRequestMessage Internal(HttpMethod method, string url, object? body = null)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        if (body is not null)
        {
            req.Content = JsonContent.Create(body);
        }

        return req;
    }

    [Fact]
    public async Task InternalSessionEndpointsIssueRotateCheckAndRevoke()
    {
        HttpClient client = factory.CreateClient();

        (await client.SendAsync(Internal(HttpMethod.Post, "/internal/auth/sessions",
            new { userId = Guid.NewGuid(), email = " ", fullName = "x", role = "Employee" })))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);

        HttpResponseMessage issuedResp = await client.SendAsync(Internal(HttpMethod.Post, "/internal/auth/sessions",
            new { userId = Guid.Empty, email = "pending@andortech.com", fullName = "Pending", role = AppRoles.Pending }));
        issuedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        IssuedAuthSessionDto issued = (await issuedResp.Content.ReadFromJsonAsync<IssuedAuthSessionDto>())!;

        JsonElement status = await (await client.SendAsync(Internal(HttpMethod.Get, $"/internal/auth/sessions/{issued.SessionId}/status")))
            .Content.ReadFromJsonAsync<JsonElement>();
        status.GetProperty("active").GetBoolean().Should().BeTrue();

        HttpResponseMessage rotatedResp = await client.SendAsync(Internal(HttpMethod.Post, "/internal/auth/sessions/refresh",
            new { refreshToken = issued.RefreshToken }));
        rotatedResp.StatusCode.Should().Be(HttpStatusCode.OK);
        IssuedAuthSessionDto rotated = (await rotatedResp.Content.ReadFromJsonAsync<IssuedAuthSessionDto>())!;

        (await client.SendAsync(Internal(HttpMethod.Post, "/internal/auth/sessions/refresh",
            new { refreshToken = "unknown" }))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        JsonElement revoked = await (await client.SendAsync(Internal(HttpMethod.Post, "/internal/auth/sessions/revoke",
            new { sessionId = rotated.SessionId }))).Content.ReadFromJsonAsync<JsonElement>();
        revoked.GetProperty("revokedSessionIds").GetArrayLength().Should().Be(1);

        JsonElement after = await (await client.SendAsync(Internal(HttpMethod.Get, $"/internal/auth/sessions/{rotated.SessionId}/status")))
            .Content.ReadFromJsonAsync<JsonElement>();
        after.GetProperty("active").GetBoolean().Should().BeFalse();
    }
}
