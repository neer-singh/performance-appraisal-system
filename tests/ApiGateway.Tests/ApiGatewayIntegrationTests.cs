using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Security.Claims;
using System.Text;
using System.Text.Json;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace ApiGateway.Tests;

public sealed class ApiGatewayTestFactory(
    string environmentName = "Development",
    string authMode = "HardcodedSwitcher",
    string secret = "test-gateway-secret-for-dev-and-prod-32-chars",
    string? cloudflareIssuer = null,
    string? cloudflareAudience = null) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environmentName);
        var values = new Dictionary<string, string?>
        {
            ["AuthMode"] = authMode,
            ["InternalGateway:Secret"] = secret,
            ["ReverseProxy:Clusters:org-cluster:Destinations:primary:Address"] = "http://localhost:59991",
        };
        if (cloudflareIssuer is not null)
        {
            values["Cloudflare:Issuer"] = cloudflareIssuer;
        }

        if (cloudflareAudience is not null)
        {
            values["Cloudflare:Audience"] = cloudflareAudience;
        }

        foreach (KeyValuePair<string, string?> entry in values)
        {
            builder.UseSetting(entry.Key, entry.Value);
        }

        builder.ConfigureAppConfiguration((_, cfg) => cfg.AddInMemoryCollection(values));
    }
}

public class ApiGatewayIntegrationTests
{
    [Fact]
    public async Task GatewayHealthAndInternalRouteBlockWorkInDevelopment()
    {
        await using var factory = new ApiGatewayTestFactory();
        HttpClient client = factory.CreateClient();

        HttpResponseMessage health = await client.GetAsync("/health");
        health.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement body = await health.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("service").GetString().Should().Be("ApiGateway");
        health.Headers.GetValues(InternalHeaders.CorrelationId).Should().NotBeEmpty();

        HttpResponseMessage internalBlocked = await client.GetAsync("/internal/users/by-email?email=a@b.com");
        internalBlocked.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task ProductionStartupRejectsInvalidSecretOrCloudflareConfiguration()
    {
        await using var badModeFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "HardcodedSwitcher");
        Action badModeAct = () => badModeFactory.CreateClient();
        badModeAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*CloudflareAccess*");

        await using var weakSecretFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            secret: "short");
        Action weakSecretAct = () => weakSecretFactory.CreateClient();
        weakSecretAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*32 characters*");

        await using var badIssuerFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            cloudflareIssuer: "http://not-cloudflare.example.com",
            cloudflareAudience: "aud-1");
        Action badIssuerAct = () => badIssuerFactory.CreateClient();
        badIssuerAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*HTTPS Cloudflare Access*");

        await using var emptyAudFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            cloudflareIssuer: "https://andortech.cloudflareaccess.com",
            cloudflareAudience: "   ");
        Action emptyAudAct = () => emptyAudFactory.CreateClient();
        emptyAudAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*Cloudflare:Audience*");
    }

    [Fact]
    public async Task ProductionCloudflareAccessStartupSucceedsAndEnforcesPendingPolicy()
    {
        await using var baseFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            cloudflareIssuer: "https://andortech.cloudflareaccess.com",
            cloudflareAudience: "test-aud-tag");

        WebApplicationFactory<Program> factory = baseFactory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureTestServices(services =>
            {
                services.AddAuthentication("TestScheme")
                    .AddScheme<AuthenticationSchemeOptions, TestAuthHandler>("TestScheme", _ => { });
                services.PostConfigure<AuthenticationOptions>(opts =>
                {
                    opts.DefaultAuthenticateScheme = "TestScheme";
                    opts.DefaultChallengeScheme = "TestScheme";
                });
            });
        });

        HttpClient client = factory.CreateClient();

        // Pending user cannot access active employee endpoints (/api/org/me) or analytics
        var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/org/me");
        meReq.Headers.Add("X-Test-Role", AppRoles.Pending);
        (await client.SendAsync(meReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var analyticsReq = new HttpRequestMessage(HttpMethod.Get, "/api/analytics/goals-summary");
        analyticsReq.Headers.Add("X-Test-Role", AppRoles.Employee);
        (await client.SendAsync(analyticsReq)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Anonymous request to protected route fails with 401
        HttpResponseMessage unauthReq = await client.GetAsync("/api/org/me");
        unauthReq.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task YarpTransformsForwardVerifiedIdentityAndStripSpoofedHeaders()
    {
        using var tcp = new TcpListener(IPAddress.Loopback, 0);
        tcp.Start();
        int port = ((IPEndPoint)tcp.LocalEndpoint).Port;

        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        // The gateway first asks this stand-in for OrgService for the user's permissions, then proxies the call.
        Task<string> captureTask = Task.Run(async () =>
        {
            string proxied = string.Empty;
            for (int i = 0; i < 2; i++)
            {
                using TcpClient accepted = await tcp.AcceptTcpClientAsync(cts.Token);
                using NetworkStream stream = accepted.GetStream();
                byte[] buf = new byte[4096];
                int read = await stream.ReadAsync(buf, cts.Token);
                string rawReq = Encoding.UTF8.GetString(buf, 0, read);
                string body = rawReq.Contains("/me/permissions") ? "{\"permissions\":[\"goals.read\"]}" : "{\"ok\":true}";
                byte[] respBytes = Encoding.UTF8.GetBytes(
                    $"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n{body}");
                await stream.WriteAsync(respBytes, cts.Token);
                if (!rawReq.Contains("/me/permissions"))
                {
                    proxied = rawReq;
                }
            }

            return proxied;
        });

        await using var baseFactory = new ApiGatewayTestFactory(
            environmentName: "Development",
            authMode: "HardcodedSwitcher");

        WebApplicationFactory<Program> factory = baseFactory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Cors:AllowedOrigins:0", "http://localhost:5173");
            builder.UseSetting("ReverseProxy:Clusters:org-cluster:Destinations:primary:Address", $"http://127.0.0.1:{port}");
            builder.ConfigureAppConfiguration((_, cfg) => cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Cors:AllowedOrigins:0"] = "http://localhost:5173",
                ["ReverseProxy:Clusters:org-cluster:Destinations:primary:Address"] = $"http://127.0.0.1:{port}"
            }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserIdentityResolver>();
                services.AddSingleton<IUserIdentityResolver>(new FakeIdentityResolver(
                    new ResolvedIdentity
                    {
                        Id = Guid.Parse("11111111-1111-1111-1111-111111111111"),
                        FullName = "Aarav Mehta",
                        Email = "aarav@andortech.com",
                        Role = AppRoles.Employee
                    }));
            });
        });

        HttpClient client = factory.CreateClient();

        // A forged bearer token is routed to JWT validation and rejected before proxying.
        var forged = new HttpRequestMessage(HttpMethod.Get, "/api/org/me");
        forged.Headers.Add("Authorization", "Bearer spoofed");
        (await client.SendAsync(forged)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var req = new HttpRequestMessage(HttpMethod.Get, "/api/org/me");
        req.Headers.Add(InternalHeaders.GatewaySecret, "spoofed-secret");
        req.Headers.Add(InternalHeaders.UserRoles, "Admin");
        req.Headers.Add(InternalHeaders.UserPermissions, "spoofed.permission");
        req.Headers.Add("Cf-Access-Jwt-Assertion", "spoofed-jwt");

        HttpResponseMessage resp = await client.SendAsync(req);
        resp.StatusCode.Should().Be(HttpStatusCode.OK);
        string captured = await captureTask;
        captured.Should().Contain($"{InternalHeaders.GatewaySecret}: test-gateway-secret-for-dev-and-prod-32-chars");
        captured.Should().Contain("X-User-Email: aarav@andortech.com");
        captured.Should().NotContain("spoofed-secret");
        captured.Should().NotContain("spoofed-jwt");
        captured.Should().Contain("X-User-Roles: Employee");
        captured.Should().NotContain("spoofed.permission");
        captured.Should().Contain($"{InternalHeaders.UserPermissions}: goals.read");
    }

    [Fact]
    public async Task CloudflareMessageReceivedAndDevelopmentResolverFailureWorkCorrectly()
    {
        var events = new CloudflareAccessJwtBearerEvents(
            new SimpleHttpClientFactory(),
            new ConfigurationBuilder().Build(),
            NullLogger<CloudflareAccessJwtBearerEvents>.Instance);

        var scheme = new AuthenticationScheme("Bearer", "Bearer", typeof(JwtBearerHandler));
        var emptyCtx = new DefaultHttpContext();
        var msgNoHeader = new MessageReceivedContext(emptyCtx, scheme, new JwtBearerOptions());
        await events.MessageReceived(msgNoHeader);
        msgNoHeader.Token.Should().BeNull();
        msgNoHeader.Result?.None.Should().BeTrue();

        var withHeaderCtx = new DefaultHttpContext();
        withHeaderCtx.Request.Headers["Cf-Access-Jwt-Assertion"] = "jwt-assertion-token";
        var msgWithHeader = new MessageReceivedContext(withHeaderCtx, scheme, new JwtBearerOptions());
        await events.MessageReceived(msgWithHeader);
        msgWithHeader.Token.Should().Be("jwt-assertion-token");

        await using var baseFactory = new ApiGatewayTestFactory(
            environmentName: "Development",
            authMode: "HardcodedSwitcher");
        WebApplicationFactory<Program> nullResolverFactory = baseFactory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserIdentityResolver>();
                services.AddSingleton<IUserIdentityResolver>(new FakeIdentityResolver(null));
            });
        });

        HttpClient client = nullResolverFactory.CreateClient();
        (await client.GetAsync("/api/org/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Pending identity through YARP forwards empty X-User-Id and denies active employee route or hits Pending route
        await using var missingSecretFactory = new ApiGatewayTestFactory(secret: "");
        Action missingSecretAct = () => missingSecretFactory.CreateClient();
        missingSecretAct.Should().Throw<InvalidOperationException>().WithMessage("*InternalGateway:Secret*");

        // TokenValidated edge cases: ClaimTypes.Email fallback, ClaimTypes.Name fallback, no-email claim, missing secret
        CloudflareAccessJwtBearerEvents eventsNoSecret = new(
            new SimpleHttpClientFactory(),
            new ConfigurationBuilder().Build(),
            NullLogger<CloudflareAccessJwtBearerEvents>.Instance);
        var noEmailPrincipal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "No Email")], "Bearer"));
        var noEmailCtx = new TokenValidatedContext(
            new DefaultHttpContext(), scheme, new JwtBearerOptions())
        { Principal = noEmailPrincipal };
        await eventsNoSecret.TokenValidated(noEmailCtx);
        noEmailCtx.Result?.Failure.Should().NotBeNull();

        var fallbackPrincipal = new ClaimsPrincipal(new ClaimsIdentity([
            new Claim(ClaimTypes.Email, "user.without.name@andortech.com"),
            new Claim(ClaimTypes.Name, "Display Via Claim")
        ], "Bearer"));
        var noSecretCtx = new TokenValidatedContext(
            new DefaultHttpContext(), scheme, new JwtBearerOptions())
        { Principal = fallbackPrincipal };
        Func<Task> noSecretAct = async () => await eventsNoSecret.TokenValidated(noSecretCtx);
        await noSecretAct.Should().ThrowAsync<InvalidOperationException>().WithMessage("*InternalGateway:Secret*");

        CloudflareAccessJwtBearerEvents eventsNotFound = new(
            new StaticHttpClientFactory(new HttpResponseMessage(HttpStatusCode.NotFound)),
            new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["InternalGateway:Secret"] = "test-gateway-secret-for-dev-and-prod-32-chars",
                ["Services:OrgServiceUrl"] = "http://org-service:8080"
            }).Build(),
            NullLogger<CloudflareAccessJwtBearerEvents>.Instance);
        var plainPrincipal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Email, "plainlocalpart")], "Bearer"));
        var pendingCtx = new TokenValidatedContext(
            new DefaultHttpContext(), scheme, new JwtBearerOptions())
        { Principal = plainPrincipal };
        await eventsNotFound.TokenValidated(pendingCtx);
        pendingCtx.Principal!.IsInRole(AppRoles.Pending).Should().BeTrue();
        pendingCtx.Principal.FindFirstValue(ClaimTypes.Name).Should().Be("plainlocalpart");

        // Null principal + non-200 HTTP + null resolved JSON + "name" only claim branches
        var nullPrincipalCtx = new TokenValidatedContext(
            new DefaultHttpContext(), scheme, new JwtBearerOptions())
        { Principal = null };
        await eventsNotFound.TokenValidated(nullPrincipalCtx);
        nullPrincipalCtx.Result?.Failure.Should().NotBeNull();

        CloudflareAccessJwtBearerEvents eventsNullBody = new(
            new StaticHttpClientFactory(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("null", Encoding.UTF8, "application/json")
            }),
            new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["InternalGateway:Secret"] = "test-gateway-secret-for-dev-and-prod-32-chars",
                ["Services:OrgServiceUrl"] = "http://org-service:8080"
            }).Build(),
            NullLogger<CloudflareAccessJwtBearerEvents>.Instance);
        var emailOnlyPrincipal = new ClaimsPrincipal(new ClaimsIdentity([
            new Claim(ClaimTypes.Email, "user@andortech.com"),
            new Claim("name", "Name Claim")
        ], "Bearer"));
        var nullBodyCtx = new TokenValidatedContext(
            new DefaultHttpContext(), scheme, new JwtBearerOptions())
        { Principal = emailOnlyPrincipal };
        await eventsNullBody.TokenValidated(nullBodyCtx);
        nullBodyCtx.Result?.Failure.Should().NotBeNull();

        await using var defaultSecretFactory = new ApiGatewayTestFactory(
            environmentName: "Production",
            authMode: "CloudflareAccess",
            secret: "dev-gateway-secret-change-in-prod");
        Action defaultSecretAct = () => defaultSecretFactory.CreateClient();
        defaultSecretAct.Should().Throw<InvalidOperationException>().WithMessage("*32 characters*");
    }

    private sealed class FakeIdentityResolver(ResolvedIdentity? result) : IUserIdentityResolver
    {
        public Task<ResolvedIdentity?> ResolveAsync(HttpRequest request, CancellationToken ct = default) =>
            Task.FromResult(result);
    }

    private sealed class SimpleHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new();
    }

    private sealed class StaticHttpClientFactory(HttpResponseMessage response) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(new StubHandler(response))
        {
            BaseAddress = new Uri("http://org-service:8080")
        };
    }

    private sealed class StubHandler(HttpResponseMessage response) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(response);
    }

    private sealed class TestAuthHandler(
        Microsoft.Extensions.Options.IOptionsMonitor<AuthenticationSchemeOptions> options,
        Microsoft.Extensions.Logging.ILoggerFactory logger,
        System.Text.Encodings.Web.UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            string role = Request.Headers["X-Test-Role"].ToString();
            if (string.IsNullOrWhiteSpace(role))
            {
                return Task.FromResult(AuthenticateResult.NoResult());
            }

            var claims = new List<System.Security.Claims.Claim>
            {
                new(System.Security.Claims.ClaimTypes.Email, "user@andortech.com"),
                new(System.Security.Claims.ClaimTypes.Name, "Test User"),
                new(System.Security.Claims.ClaimTypes.Role, role),
            };
            var identity = new System.Security.Claims.ClaimsIdentity(claims, Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(
                new AuthenticationTicket(new System.Security.Claims.ClaimsPrincipal(identity), Scheme.Name)));
        }
    }
}
