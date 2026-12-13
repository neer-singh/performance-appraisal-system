using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace ApiGateway.Tests;

public class EntraIdAuthenticationTests
{
    private const string TenantId = "11111111-1111-1111-1111-111111111111";
    private const string ClientId = "22222222-2222-2222-2222-222222222222";
    private const string ObjectId = "33333333-3333-3333-3333-333333333333";

    private static IConfiguration Config(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

    private static EntraIdSettings Settings() => EntraIdSettings.FromConfiguration(Config(new()
    {
        ["EntraId:TenantId"] = TenantId,
        ["EntraId:ClientId"] = ClientId
    }));

    [Fact]
    public void SettingsValidateTenantClientAndInstanceAndDefaultTheAudience()
    {
        EntraIdSettings settings = Settings();
        settings.Authority.Should().Be($"https://login.microsoftonline.com/{TenantId}/v2.0");
        settings.Audiences.Should().Equal($"api://{ClientId}", ClientId);
        settings.Issuers.Should().Contain($"https://sts.windows.net/{TenantId}/");

        EntraIdSettings custom = EntraIdSettings.FromConfiguration(Config(new()
        {
            ["EntraId:TenantId"] = TenantId,
            ["EntraId:ClientId"] = ClientId,
            ["EntraId:Audience"] = "api://peoplepulse"
        }));
        custom.Audiences.Should().Contain("api://peoplepulse");

        Action badTenant = () => EntraIdSettings.FromConfiguration(Config(new() { ["EntraId:TenantId"] = "common", ["EntraId:ClientId"] = ClientId }));
        badTenant.Should().Throw<InvalidOperationException>().WithMessage("*TenantId*");
        Action badClient = () => EntraIdSettings.FromConfiguration(Config(new() { ["EntraId:TenantId"] = TenantId }));
        badClient.Should().Throw<InvalidOperationException>().WithMessage("*ClientId*");
        Action badInstance = () => EntraIdSettings.FromConfiguration(Config(new()
        {
            ["EntraId:Instance"] = "http://login.example.com/path",
            ["EntraId:TenantId"] = TenantId,
            ["EntraId:ClientId"] = ClientId
        }));
        badInstance.Should().Throw<InvalidOperationException>().WithMessage("*Instance*");
    }

    [Fact]
    public void RoutingRecognisesOnlyTokensIssuedForTheTenant()
    {
        EntraIdSettings settings = Settings();
        var handler = new JwtSecurityTokenHandler();
        string v2 = handler.WriteToken(new JwtSecurityToken(issuer: $"https://login.microsoftonline.com/{TenantId}/v2.0"));
        string v1 = handler.WriteToken(new JwtSecurityToken(issuer: $"https://sts.windows.net/{TenantId}/"));
        string otherTenant = handler.WriteToken(new JwtSecurityToken(issuer: "https://login.microsoftonline.com/99999999-9999-9999-9999-999999999999/v2.0"));

        settings.LooksLikeEntraToken(v2).Should().BeTrue();
        settings.LooksLikeEntraToken(v1).Should().BeTrue();
        settings.LooksLikeEntraToken(otherTenant).Should().BeFalse();
        settings.LooksLikeEntraToken("not-a-jwt").Should().BeFalse();
        settings.LooksLikeEntraToken(null).Should().BeFalse();
    }

    [Fact]
    public async Task TokenValidatedMapsObjectIdToEmployeeWithRoleFromDatabase()
    {
        var employeeId = Guid.NewGuid();
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = JsonContent.Create(new ResolvedIdentity
            {
                Id = employeeId,
                FullName = "Kavita Rao",
                Email = "kavita@andortech.com",
                Role = AppRoles.Manager
            })
        });
        TokenValidatedContext context = Context(("tid", TenantId), ("oid", ObjectId), ("preferred_username", "Kavita@AndorTech.com"), ("roles", "Admin"));

        await Events(handler).TokenValidated(context);

        context.Principal!.FindFirstValue(ClaimTypes.NameIdentifier).Should().Be(employeeId.ToString());
        context.Principal.IsInRole(AppRoles.Manager).Should().BeTrue();
        context.Principal.IsInRole(AppRoles.Admin).Should().BeFalse("roles in the Microsoft token are ignored");
        handler.Requests.Single().RequestUri!.PathAndQuery
            .Should().Be($"/internal/users/by-entra-id?objectId={ObjectId}&email=kavita%40andortech.com");
    }

    [Fact]
    public async Task TokenValidatedAcceptsLongClaimNamesAndIssuesPendingForUnknownPeople()
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.NotFound));
        TokenValidatedContext context = Context(
            ("http://schemas.microsoft.com/identity/claims/tenantid", TenantId),
            ("http://schemas.microsoft.com/identity/claims/objectidentifier", ObjectId),
            ("upn", "new.joiner@andortech.com"));

        await Events(handler).TokenValidated(context);

        context.Result.Should().BeNull();
        context.Principal!.IsInRole(AppRoles.Pending).Should().BeTrue();
        context.Principal.FindFirstValue(ClaimTypes.Name).Should().Be("new.joiner");
    }

    [Fact]
    public async Task TokenValidatedRejectsOtherTenantsMissingIdsAndLookupFailures()
    {
        async Task<string?> Failure(HttpStatusCode status, params (string Type, string Value)[] claims)
        {
            TokenValidatedContext context = Context(claims);
            await Events(new RecordingHandler(_ => new HttpResponseMessage(status) { Content = JsonContent.Create(new ResolvedIdentity()) }))
                .TokenValidated(context);
            return context.Result?.Failure?.Message;
        }

        (await Failure(HttpStatusCode.OK, ("tid", "99999999-9999-9999-9999-999999999999"), ("oid", ObjectId)))
            .Should().Contain("different organisation");
        (await Failure(HttpStatusCode.OK, ("tid", TenantId))).Should().Contain("no object ID");
        (await Failure(HttpStatusCode.NotFound, ("tid", TenantId), ("oid", ObjectId))).Should().Contain("no email");
        (await Failure(HttpStatusCode.InternalServerError, ("tid", TenantId), ("oid", ObjectId), ("email", "a@andortech.com")))
            .Should().Contain("lookup failed");
        (await Failure(HttpStatusCode.OK, ("tid", TenantId), ("oid", ObjectId), ("email", "a@andortech.com")))
            .Should().Contain("not assigned");
    }

    [Fact]
    public async Task MessageReceivedUsesQueryTokenOnlyForTheNotificationHub()
    {
        EntraIdJwtBearerEvents events = Events(new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)));

        MessageReceivedContext hub = Message("/api/notifications/hub/negotiate", "hub-token");
        await events.MessageReceived(hub);
        hub.Token.Should().Be("hub-token");

        MessageReceivedContext api = Message("/api/org/me", "query-token");
        await events.MessageReceived(api);
        api.Token.Should().BeNull();
    }

    [Fact]
    public async Task ProductionStartupAcceptsEntraIdAndRejectsBadConfiguration()
    {
        await using var bad = new EntraGatewayFactory(tenantId: "not-a-guid");
        Action badStart = () => bad.CreateClient();
        badStart.Should().Throw<InvalidOperationException>().WithMessage("*TenantId*");

        await using var good = new EntraGatewayFactory(tenantId: TenantId);
        HttpClient client = good.CreateClient();
        (await client.GetAsync("/health")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.GetAsync("/api/org/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var request = new HttpRequestMessage(HttpMethod.Get, "/api/org/me");
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", "not-a-jwt");
        (await client.SendAsync(request)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    private static EntraIdJwtBearerEvents Events(RecordingHandler handler) => new(
        new SingleClientFactory(handler),
        Config(new() { ["InternalGateway:Secret"] = "test-secret" }),
        Settings(),
        NullLogger<EntraIdJwtBearerEvents>.Instance);

    private static TokenValidatedContext Context(params (string Type, string Value)[] claims)
    {
        var scheme = new AuthenticationScheme(EntraIdSettings.Scheme, EntraIdSettings.Scheme, typeof(JwtBearerHandler));
        return new TokenValidatedContext(new DefaultHttpContext(), scheme, new JwtBearerOptions())
        {
            Principal = new ClaimsPrincipal(new ClaimsIdentity(claims.Select(c => new Claim(c.Type, c.Value)), EntraIdSettings.Scheme))
        };
    }

    private static MessageReceivedContext Message(string path, string queryToken)
    {
        var httpContext = new DefaultHttpContext();
        httpContext.Request.Path = path;
        httpContext.Request.QueryString = new QueryString($"?access_token={queryToken}");
        var scheme = new AuthenticationScheme(EntraIdSettings.Scheme, EntraIdSettings.Scheme, typeof(JwtBearerHandler));
        return new MessageReceivedContext(httpContext, scheme, new JwtBearerOptions());
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            return Task.FromResult(respond(request));
        }
    }

    private sealed class SingleClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false) { BaseAddress = new Uri("http://org.test") };
    }

    private sealed class EntraGatewayFactory(string tenantId) : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Production");
            builder.UseSetting("AuthMode", "EntraId");
            builder.UseSetting("InternalGateway:Secret", "test-gateway-secret-for-dev-and-prod-32-chars");
            builder.UseSetting("Auth:JwtSigningKey", "test-signing-key-that-is-at-least-32-characters-long");
            builder.UseSetting("EntraId:TenantId", tenantId);
            builder.UseSetting("EntraId:ClientId", ClientId);
            builder.UseSetting("ReverseProxy:Clusters:org-cluster:Destinations:primary:Address", "http://localhost:59991");
        }
    }
}
