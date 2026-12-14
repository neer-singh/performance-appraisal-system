using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;

namespace ApiGateway.Tests;

public class GatewaySessionAuthTests
{
    private const string Secret = "test-gateway-secret-for-dev-and-prod-32-chars";
    private static readonly Guid UserId = Guid.Parse("11111111-1111-1111-1111-111111111111");

    private static readonly ResolvedIdentity Employee = new()
    {
        Id = UserId,
        FullName = "Aarav Mehta",
        Email = "aarav@andortech.com",
        Role = AppRoles.Employee
    };

    private static GatewaySessionTicket Ticket(string refresh = "refresh-1") => new(
        Guid.NewGuid(),
        UserId,
        Employee.Email,
        Employee.FullName,
        Employee.Role,
        refresh,
        DateTime.UtcNow,
        DateTime.UtcNow.AddMinutes(20),
        DateTime.UtcNow.AddHours(12));

    private static JwtSessionTokenService TokenService(string environment = "Development", Dictionary<string, string?>? extra = null)
    {
        var values = new Dictionary<string, string?> { ["InternalGateway:Secret"] = Secret };
        foreach (KeyValuePair<string, string?> entry in extra ?? [])
        {
            values[entry.Key] = entry.Value;
        }

        IConfiguration config = new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        return new JwtSessionTokenService(config, new TestHostEnvironment(environment));
    }

    private static (WebApplicationFactory<Program> Factory, FakeSessionStore Store) CreateApp(
        string authMode = "HardcodedSwitcher",
        string? sharedPassword = null)
    {
        var store = new FakeSessionStore();
        WebApplicationFactory<Program> factory = new ApiGatewayTestFactory(authMode: authMode).WithWebHostBuilder(builder =>
        {
            if (sharedPassword is not null)
            {
                builder.UseSetting("Auth:SharedPassword", sharedPassword);
            }

            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<ISessionStore>();
                services.AddSingleton<ISessionStore>(store);
            });
        });
        return (factory, store);
    }

    private static HttpRequestMessage Post(string path, string? bearer = null, string? refreshCookie = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, path);
        if (bearer is not null)
        {
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        }

        if (refreshCookie is not null)
        {
            req.Headers.Add("Cookie", $"pas_refresh_token={refreshCookie}");
        }

        return req;
    }

    [Fact]
    public void PolicyOptionsClampConfiguredValuesToSafeBounds()
    {
        IConfiguration config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:AccessTokenMinutes"] = "1",
            ["Auth:IdleTimeoutMinutes"] = "999",
            ["Auth:AbsoluteTimeoutHours"] = "0",
            ["Auth:ClockSkewSeconds"] = "500"
        }).Build();

        var policy = AuthPolicyOptions.FromConfiguration(config);

        policy.Should().Be(new AuthPolicyOptions(5, 120, 1, 120, "pas_refresh_token"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("short")]
    [InlineData("dev-gateway-secret-change-in-prod")]
    [InlineData("REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS_PLEASE")]
    public void WeakSecretsAreRejected(string? value)
    {
        Action act = () => JwtSessionTokenService.ValidateStrongSecret(value, "Auth:JwtSigningKey");
        act.Should().Throw<InvalidOperationException>().WithMessage("*Auth:JwtSigningKey*");
    }

    [Fact]
    public void TokenServiceRejectsWeakExplicitKeyOutsideDevelopmentAndMissingSecret()
    {
        Action weak = () => TokenService("Production", new Dictionary<string, string?> { ["Auth:JwtSigningKey"] = "weak" });
        weak.Should().Throw<InvalidOperationException>();

        IConfiguration empty = new ConfigurationBuilder().Build();
        Action missing = () => _ = new JwtSessionTokenService(empty, new TestHostEnvironment("Development"));
        missing.Should().Throw<InvalidOperationException>().WithMessage("*InternalGateway:Secret*");

        Action strong = () => TokenService("Production", new Dictionary<string, string?>
        {
            ["Auth:JwtSigningKey"] = "a-strong-explicit-signing-key-with-plenty-of-entropy"
        });
        strong.Should().NotThrow();
    }

    [Fact]
    public void IssuedTokensValidateAndCarrySessionClaims()
    {
        JwtSessionTokenService service = TokenService();
        var sid = Guid.NewGuid();
        (string token, DateTime expires, string jti) = service.IssueAccessToken(sid, Employee, DateTime.UtcNow);

        ClaimsPrincipal principal = new JwtSecurityTokenHandler { MapInboundClaims = false }
            .ValidateToken(token, service.CreateValidationParameters(), out SecurityToken _);

        principal.FindFirstValue("sid").Should().Be(sid.ToString());
        principal.FindFirstValue(JwtRegisteredClaimNames.Jti).Should().Be(jti);
        principal.FindFirstValue("auth_time").Should().NotBeNullOrWhiteSpace();
        expires.Should().BeAfter(DateTime.UtcNow);

        JwtSessionTokenService otherKey = TokenService(extra: new Dictionary<string, string?>
        {
            ["Auth:JwtSigningKey"] = "a-different-signing-key-that-must-not-validate"
        });
        Action foreign = () => new JwtSecurityTokenHandler().ValidateToken(token, otherKey.CreateValidationParameters(), out _);
        foreign.Should().Throw<SecurityTokenException>();
    }

    [Fact]
    public void RevocationCacheTracksTokensAndSessionsUntilExpiry()
    {
        var cache = new SessionRevocationCache();
        var sid = Guid.NewGuid();
        var expiredSid = Guid.NewGuid();

        cache.RevokeAccessToken(null, DateTimeOffset.UtcNow.AddMinutes(5));
        cache.RevokeSession(Guid.Empty, DateTimeOffset.UtcNow.AddMinutes(5));
        cache.RevokeAccessToken("expired", DateTimeOffset.UtcNow.AddMinutes(-1));
        cache.RevokeSession(expiredSid, DateTimeOffset.UtcNow.AddMinutes(-1));
        cache.RevokeAccessToken("live", DateTimeOffset.UtcNow.AddMinutes(5));
        cache.RevokeSession(sid, DateTimeOffset.UtcNow.AddMinutes(5));

        cache.IsRevoked("live", null).Should().BeTrue();
        cache.IsRevoked(null, sid).Should().BeTrue();
        cache.IsRevoked("expired", expiredSid).Should().BeFalse();
        cache.IsRevoked(null, Guid.Empty).Should().BeFalse();
        cache.IsRevoked("unknown", Guid.NewGuid()).Should().BeFalse();
    }

    [Fact]
    public async Task OrgHttpSessionStoreCallsInternalEndpointsWithGatewaySecret()
    {
        GatewaySessionTicket ticket = Ticket();
        var handler = new RoutingHandler(req => req.RequestUri!.AbsolutePath switch
        {
            "/internal/users/11111111-1111-1111-1111-111111111111" => Json(Employee),
            "/internal/users/by-email" when req.RequestUri.Query == "?email=aarav%40andortech.com" => Json(Employee),
            "/internal/auth/sessions" => Json(ticket),
            "/internal/auth/sessions/refresh" => Json(ticket with { RefreshToken = "rotated" }),
            "/internal/auth/sessions/revoke" => Json(new { revokedSessionIds = new[] { ticket.SessionId } }),
            var p when p.EndsWith("/status", StringComparison.Ordinal) => Json(new { active = true }),
            _ => new HttpResponseMessage(HttpStatusCode.NotFound)
        });
        OrgHttpSessionStore store = Store(handler);
        AuthPolicyOptions policy = TokenService().Policy;

        (await store.GetActiveUserByIdAsync(UserId, CancellationToken.None))!.Email.Should().Be(Employee.Email);
        (await store.GetActiveUserByEmailAsync("aarav@andortech.com", CancellationToken.None))!.Id.Should().Be(UserId);
        (await store.IssueSessionAsync(Employee, policy, CancellationToken.None))!.SessionId.Should().Be(ticket.SessionId);
        (await store.RotateSessionAsync("refresh-1", policy, CancellationToken.None))!.RefreshToken.Should().Be("rotated");
        (await store.RevokeSessionAsync(new GatewayRevokeRequest(ticket.SessionId, null, false, null, null, "test"), CancellationToken.None))
            .Should().ContainSingle().Which.Should().Be(ticket.SessionId);
        (await store.IsSessionActiveAsync(ticket.SessionId, CancellationToken.None)).Should().BeTrue();

        handler.Requests.Should().OnlyContain(r => r.Headers.GetValues(InternalHeaders.GatewaySecret).Single() == Secret);
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.InternalServerError)]
    public async Task OrgHttpSessionStoreFailsClosedOnErrorResponses(HttpStatusCode status)
    {
        OrgHttpSessionStore store = Store(new RoutingHandler(_ => new HttpResponseMessage(status)));
        AuthPolicyOptions policy = TokenService().Policy;

        (await store.GetActiveUserByIdAsync(UserId, CancellationToken.None)).Should().BeNull();
        (await store.GetActiveUserByEmailAsync("aarav@andortech.com", CancellationToken.None)).Should().BeNull();
        (await store.IssueSessionAsync(Employee, policy, CancellationToken.None)).Should().BeNull();
        (await store.RotateSessionAsync("x", policy, CancellationToken.None)).Should().BeNull();
        (await store.RevokeSessionAsync(new GatewayRevokeRequest(null, null, true, UserId, null, null), CancellationToken.None))
            .Should().BeEmpty();
        (await store.IsSessionActiveAsync(Guid.NewGuid(), CancellationToken.None)).Should().BeFalse();
    }

    [Fact]
    public async Task OrgHttpSessionStoreRequiresGatewaySecret()
    {
        var store = new OrgHttpSessionStore(
            new HandlerClientFactory(new RoutingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK))),
            new ConfigurationBuilder().Build());
        Func<Task> act = () => store.IsSessionActiveAsync(Guid.NewGuid(), CancellationToken.None);
        await act.Should().ThrowAsync<InvalidOperationException>();
    }

    [Fact]
    public async Task PolicyEndpointPublishesTimeoutsAnonymously()
    {
        (WebApplicationFactory<Program> factory, _) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;

        JsonElement body = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/auth/policy");

        body.GetProperty("authMode").GetString().Should().Be("HardcodedSwitcher");
        body.GetProperty("accessTokenMinutes").GetInt32().Should().Be(15);
    }

    [Fact]
    public async Task DevLoginValidatesInputUserAndSessionCreation()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();

        (await client.PostAsJsonAsync("/api/auth/dev-login", new { userId = Guid.Empty })).StatusCode
            .Should().Be(HttpStatusCode.BadRequest);
        (await client.PostAsJsonAsync("/api/auth/dev-login", new { userId = UserId })).StatusCode
            .Should().Be(HttpStatusCode.Unauthorized);

        store.User = Employee;
        (await client.PostAsJsonAsync("/api/auth/dev-login", new { userId = UserId })).StatusCode
            .Should().Be(HttpStatusCode.ServiceUnavailable);

        store.IssuedTicket = Ticket();
        HttpResponseMessage ok = await client.PostAsJsonAsync("/api/auth/dev-login", new { userId = UserId });
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        ok.Headers.CacheControl!.NoStore.Should().BeTrue();
        ok.Headers.GetValues("Set-Cookie").Single().Should().Contain("pas_refresh_token=refresh-1").And.Contain("httponly");
        AuthSessionResponse? session = await ok.Content.ReadFromJsonAsync<AuthSessionResponse>();
        session!.User.Email.Should().Be(Employee.Email);
        session.AccessToken.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task PasswordLoginSignsInTheNamedUserAndRejectsBadCredentials()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp("JwtToken", "Shared-Pass-1");
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();
        store.User = Employee;

        HttpResponseMessage wrong = await client.PostAsJsonAsync("/api/auth/login", new { username = "aarav", password = "nope" });
        wrong.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await wrong.Content.ReadAsStringAsync()).Should().Contain("Invalid username or password");

        (await client.PostAsJsonAsync("/api/auth/login", new { username = "nobody", password = "Shared-Pass-1" })).StatusCode
            .Should().Be(HttpStatusCode.Unauthorized);
        (await client.PostAsJsonAsync("/api/auth/login", new { username = "  ", password = "Shared-Pass-1" })).StatusCode
            .Should().Be(HttpStatusCode.Unauthorized);
        (await client.PostAsJsonAsync("/api/auth/login", new { username = "aarav", password = "Shared-Pass-1" })).StatusCode
            .Should().Be(HttpStatusCode.ServiceUnavailable);

        store.IssuedTicket = Ticket();
        HttpResponseMessage ok = await client.PostAsJsonAsync("/api/auth/login", new { username = " Aarav ", password = "Shared-Pass-1" });
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        store.LastEmailLookup.Should().Be("aarav@andortech.com");
        ok.Headers.GetValues("Set-Cookie").Single().Should().Contain("pas_refresh_token=refresh-1");
        AuthSessionResponse? session = await ok.Content.ReadFromJsonAsync<AuthSessionResponse>();
        session!.User.Email.Should().Be(Employee.Email);
    }

    [Theory]
    [InlineData("HardcodedSwitcher", "Shared-Pass-1")]
    [InlineData("JwtToken", null)]
    public async Task PasswordLoginIsHiddenUnlessJwtModeHasASharedPassword(string authMode, string? password)
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp(authMode, password);
        await using WebApplicationFactory<Program> host = factory;
        store.User = Employee;
        store.IssuedTicket = Ticket();

        HttpResponseMessage resp = await factory.CreateClient()
            .PostAsJsonAsync("/api/auth/login", new { username = "aarav", password = "Shared-Pass-1" });

        resp.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData("rakesh", "andortech.com", "rakesh@andortech.com")]
    [InlineData(" Reshma@AndorTech.com ", "andortech.com", "reshma@andortech.com")]
    [InlineData("niraj", "@Example.org", "niraj@example.org")]
    [InlineData("", "andortech.com", null)]
    [InlineData(null, "andortech.com", null)]
    public void NormalizeLoginNameBuildsTheEmail(string? username, string domain, string? expected)
    {
        GatewayAuthEndpoints.NormalizeLoginName(username, domain).Should().Be(expected);
    }

    [Fact]
    public void PasswordMatchesIsExact()
    {
        GatewayAuthEndpoints.PasswordMatches("Abc@1", "Abc@1").Should().BeTrue();
        GatewayAuthEndpoints.PasswordMatches("abc@1", "Abc@1").Should().BeFalse();
        GatewayAuthEndpoints.PasswordMatches(null, "Abc@1").Should().BeFalse();
    }

    [Fact]
    public async Task DevLoginIsHiddenOutsideTheHardcodedSwitcherMode()
    {
        (WebApplicationFactory<Program> factory, _) = CreateApp(authMode: "JwtToken");
        await using WebApplicationFactory<Program> host = factory;

        HttpResponseMessage resp = await factory.CreateClient().PostAsJsonAsync("/api/auth/dev-login", new { userId = UserId });

        resp.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData(AppRoles.Admin)]
    [InlineData(AppRoles.Manager)]
    [InlineData(AppRoles.Employee)]
    [InlineData(AppRoles.Pending)]
    public async Task SessionEndpointExchangesAValidTokenForASession(string role)
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();
        string token = TokenService().IssueAccessToken(Guid.NewGuid(), new ResolvedIdentity
        {
            Id = UserId,
            Email = Employee.Email,
            FullName = Employee.FullName,
            Role = role
        }, DateTime.UtcNow).AccessToken;

        (await client.SendAsync(Post("/api/auth/session"))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await client.SendAsync(Post("/api/auth/session", token))).StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);

        store.IssuedTicket = Ticket();
        (await client.SendAsync(Post("/api/auth/session", token))).StatusCode.Should().Be(HttpStatusCode.OK);
        store.LastIssuedFor!.Role.Should().Be(role);
    }

    [Fact]
    public async Task TokensPastTheAbsoluteLifetimeAreRejected()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        store.IssuedTicket = Ticket();
        string stale = TokenService().IssueAccessToken(Guid.NewGuid(), Employee, DateTime.UtcNow.AddHours(-13)).AccessToken;

        HttpResponseMessage resp = await factory.CreateClient().SendAsync(Post("/api/auth/session", stale));

        resp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task RefreshRotatesTheCookieOrClearsItWhenTheSessionIsGone()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();

        (await client.SendAsync(Post("/api/auth/refresh"))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        HttpResponseMessage gone = await client.SendAsync(Post("/api/auth/refresh", refreshCookie: "stale"));
        gone.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        gone.Headers.GetValues("Set-Cookie").Single().Should().Contain("pas_refresh_token=;");

        store.RotatedTicket = Ticket("refresh-2");
        HttpResponseMessage rotated = await client.SendAsync(Post("/api/auth/refresh", refreshCookie: "refresh-1"));
        rotated.StatusCode.Should().Be(HttpStatusCode.OK);
        rotated.Headers.GetValues("Set-Cookie").Single().Should().Contain("pas_refresh_token=refresh-2");
        store.LastRotatedRefresh.Should().Be("refresh-1");
    }

    [Fact]
    public async Task LogoutRevokesTheSessionSoTheSameTokenIsRejected()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();
        store.IssuedTicket = Ticket();
        var sid = Guid.NewGuid();
        var otherSid = Guid.NewGuid();
        store.RevokedIds = [otherSid];
        string token = TokenService().IssueAccessToken(sid, Employee, DateTime.UtcNow).AccessToken;

        (await client.SendAsync(Post("/api/auth/session", token))).StatusCode.Should().Be(HttpStatusCode.OK);

        HttpResponseMessage logout = await client.SendAsync(Post("/api/auth/logout", token, "refresh-1"));
        logout.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement body = await logout.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("loggedOut").GetBoolean().Should().BeTrue();
        body.GetProperty("cloudflareLogoutUrl").ValueKind.Should().Be(JsonValueKind.Null);
        store.LastRevoke!.SessionId.Should().Be(sid);
        store.LastRevoke.RefreshToken.Should().Be("refresh-1");

        (await client.SendAsync(Post("/api/auth/session", token))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        string sameSessionNewToken = TokenService().IssueAccessToken(sid, Employee, DateTime.UtcNow).AccessToken;
        (await client.SendAsync(Post("/api/auth/session", sameSessionNewToken))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        string revokedSibling = TokenService().IssueAccessToken(otherSid, Employee, DateTime.UtcNow).AccessToken;
        (await client.SendAsync(Post("/api/auth/session", revokedSibling))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        (await client.SendAsync(Post("/api/auth/logout"))).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task LogoutAllRevokesEverySessionForTheUser()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        HttpClient client = factory.CreateClient();
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        store.RevokedIds = [a, b];
        string token = TokenService().IssueAccessToken(Guid.NewGuid(), Employee, DateTime.UtcNow).AccessToken;

        (await client.SendAsync(Post("/api/auth/logout-all"))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        HttpResponseMessage resp = await client.SendAsync(Post("/api/auth/logout-all", token));
        resp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await resp.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("revokedSessions").GetInt32().Should().Be(2);
        store.LastRevoke!.RevokeAllForUser.Should().BeTrue();
        store.LastRevoke.UserId.Should().Be(UserId);
        store.LastRevoke.Email.Should().Be(Employee.Email);

        string siblingToken = TokenService().IssueAccessToken(a, Employee, DateTime.UtcNow).AccessToken;
        (await client.SendAsync(Post("/api/auth/session", siblingToken))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ProductionCloudflareModeRoutesGatewayTokensAndSetsSecureCookies()
    {
        var store = new FakeSessionStore { IssuedTicket = Ticket(), RotatedTicket = Ticket("refresh-2") };
        await using var baseFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            cloudflareIssuer: "https://andortech.cloudflareaccess.com",
            cloudflareAudience: "test-aud-tag");
        await using WebApplicationFactory<Program> factory = baseFactory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<ISessionStore>();
                services.AddSingleton<ISessionStore>(store);
            }));
        HttpClient client = factory.CreateClient();
        string token = TokenService("Production").IssueAccessToken(Guid.NewGuid(), Employee, DateTime.UtcNow).AccessToken;

        (await client.SendAsync(Post("/api/auth/session"))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await client.SendAsync(Post("/api/auth/session", token))).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.PostAsJsonAsync("/api/auth/dev-login", new { userId = UserId })).StatusCode
            .Should().Be(HttpStatusCode.NotFound);

        HttpResponseMessage hub = await client.GetAsync($"/api/notifications/hub/negotiate?access_token={token}");
        hub.StatusCode.Should().NotBe(HttpStatusCode.Unauthorized);

        HttpResponseMessage refresh = await client.SendAsync(Post("/api/auth/refresh", refreshCookie: "refresh-1"));
        refresh.StatusCode.Should().Be(HttpStatusCode.OK);
        refresh.Headers.GetValues("Set-Cookie").Single().Should().Contain("secure");

        HttpResponseMessage logout = await client.SendAsync(Post("/api/auth/logout", token));
        (await logout.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("cloudflareLogoutUrl").GetString()
            .Should().Be("/cdn-cgi/access/logout");
    }

    [Fact]
    public async Task SessionEndpointHandlesSparseIdentityClaims()
    {
        (WebApplicationFactory<Program> factory, FakeSessionStore store) = CreateApp();
        await using WebApplicationFactory<Program> host = factory;
        store.IssuedTicket = Ticket();
        HttpClient client = factory.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        JwtSessionTokenService tokens = TokenService();

        string noEmail = tokens.IssueAccessToken(Guid.NewGuid(), new ResolvedIdentity
        {
            Id = UserId,
            FullName = "No Email",
            Email = string.Empty,
            Role = AppRoles.Employee
        }, DateTime.UtcNow).AccessToken;
        (await client.SendAsync(Post("/api/auth/session", noEmail))).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        string noIdOrName = tokens.IssueAccessToken(Guid.NewGuid(), new ResolvedIdentity
        {
            Id = Guid.Empty,
            FullName = string.Empty,
            Email = "anon@andortech.com",
            Role = AppRoles.Employee
        }, DateTime.UtcNow).AccessToken;
        HttpResponseMessage ok = await client.SendAsync(Post("/api/auth/session", noIdOrName));
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        ok.Headers.GetValues("Set-Cookie").Single().Should().Contain("secure");
        store.LastIssuedFor!.Id.Should().Be(Guid.Empty);
        store.LastIssuedFor.FullName.Should().Be("anon@andortech.com");
    }

    private static OrgHttpSessionStore Store(HttpMessageHandler handler) => new(
        new HandlerClientFactory(handler),
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["InternalGateway:Secret"] = Secret
        }).Build());

    private static HttpResponseMessage Json<T>(T value) => new(HttpStatusCode.OK) { Content = JsonContent.Create(value) };

    private sealed class FakeSessionStore : ISessionStore
    {
        public ResolvedIdentity? User { get; set; }
        public GatewaySessionTicket? IssuedTicket { get; set; }
        public GatewaySessionTicket? RotatedTicket { get; set; }
        public List<Guid> RevokedIds { get; set; } = [];
        public ResolvedIdentity? LastIssuedFor { get; private set; }
        public string? LastRotatedRefresh { get; private set; }
        public GatewayRevokeRequest? LastRevoke { get; private set; }

        public string? LastEmailLookup { get; private set; }

        public Task<ResolvedIdentity?> GetActiveUserByIdAsync(Guid userId, CancellationToken ct) => Task.FromResult(User);

        public Task<ResolvedIdentity?> GetActiveUserByEmailAsync(string email, CancellationToken ct)
        {
            LastEmailLookup = email;
            return Task.FromResult(User is not null && string.Equals(User.Email, email, StringComparison.OrdinalIgnoreCase) ? User : null);
        }

        public Task<GatewaySessionTicket?> IssueSessionAsync(ResolvedIdentity user, AuthPolicyOptions policy, CancellationToken ct)
        {
            LastIssuedFor = user;
            return Task.FromResult(IssuedTicket);
        }

        public Task<GatewaySessionTicket?> RotateSessionAsync(string refreshToken, AuthPolicyOptions policy, CancellationToken ct)
        {
            LastRotatedRefresh = refreshToken;
            return Task.FromResult(RotatedTicket);
        }

        public Task<List<Guid>> RevokeSessionAsync(GatewayRevokeRequest request, CancellationToken ct)
        {
            LastRevoke = request;
            return Task.FromResult(RevokedIds);
        }

        public Task<bool> IsSessionActiveAsync(Guid sessionId, CancellationToken ct) => Task.FromResult(true);
    }

    private sealed class RoutingHandler(Func<HttpRequestMessage, HttpResponseMessage> route) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            return Task.FromResult(route(request));
        }
    }

    private sealed class HandlerClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false)
        {
            BaseAddress = new Uri("http://org-service:8080")
        };
    }

    private sealed class TestHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "ApiGateway.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }
}
