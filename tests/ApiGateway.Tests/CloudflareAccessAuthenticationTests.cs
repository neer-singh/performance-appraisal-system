using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace ApiGateway.Tests;

public class CloudflareAccessAuthenticationTests
{
    [Fact]
    public async Task JwksConfigurationRetrieverLoadsSigningKeysAndExpectedIssuer()
    {
        using var rsa = RSA.Create(2048);
        RSAParameters publicKey = rsa.ExportParameters(false);
        string document = JsonSerializer.Serialize(new
        {
            keys = new[]
            {
                new
                {
                    kty = "RSA",
                    use = "sig",
                    kid = "access-key",
                    alg = "RS256",
                    n = Base64UrlEncoder.Encode(publicKey.Modulus!),
                    e = Base64UrlEncoder.Encode(publicKey.Exponent!)
                }
            }
        });

        var retriever = new CloudflareJwksConfigurationRetriever("https://team.cloudflareaccess.com");
        OpenIdConnectConfiguration configuration = await retriever.GetConfigurationAsync(
            "https://team.cloudflareaccess.com/cdn-cgi/access/certs",
            new StaticDocumentRetriever(document),
            CancellationToken.None);

        configuration.Issuer.Should().Be("https://team.cloudflareaccess.com");
        configuration.SigningKeys.Should().ContainSingle(key => key.KeyId == "access-key");
    }

    [Fact]
    public async Task JwksConfigurationRetrieverRejectsEmptySigningKeySets()
    {
        var retriever = new CloudflareJwksConfigurationRetriever("https://team.cloudflareaccess.com");

        Func<Task> act = () => retriever.GetConfigurationAsync(
            "https://team.cloudflareaccess.com/cdn-cgi/access/certs",
            new StaticDocumentRetriever("""{"keys":[]}"""),
            CancellationToken.None);

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("Cloudflare Access returned no signing keys.");
    }

    [Fact]
    public async Task TokenValidatedResolvesActiveEmployeeAndReplacesExternalClaims()
    {
        var employeeId = Guid.NewGuid();
        var identity = new ResolvedIdentity
        {
            Id = employeeId,
            FullName = "Demo Admin",
            Email = "admin@example.com",
            Role = AppRoles.Admin
        };
        var handler = new RecordingHandler(_ => new HttpResponseMessage(System.Net.HttpStatusCode.OK)
        {
            Content = JsonContent.Create(identity)
        });
        CloudflareAccessJwtBearerEvents events = CreateEvents(handler);
        TokenValidatedContext context = CreateContext("admin@example.com");

        await events.TokenValidated(context);

        ClaimsPrincipal validatedPrincipal = context.Principal!;
        validatedPrincipal.FindFirstValue(ClaimTypes.NameIdentifier).Should().Be(employeeId.ToString());
        validatedPrincipal.FindFirstValue(ClaimTypes.Email).Should().Be("admin@example.com");
        validatedPrincipal.IsInRole(AppRoles.Admin).Should().BeTrue();
        handler.Requests.Should().ContainSingle();
        handler.Requests[0].RequestUri!.PathAndQuery
            .Should().Be("/internal/users/by-email?email=admin%40example.com");
        handler.Requests[0].Headers.GetValues(InternalHeaders.GatewaySecret)
            .Should().ContainSingle().Which.Should().Be("test-secret");
    }

    [Fact]
    public async Task TokenValidatedIssuesPendingPrincipalForUnmappedEmail()
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(System.Net.HttpStatusCode.NotFound));
        CloudflareAccessJwtBearerEvents events = CreateEvents(handler);
        TokenValidatedContext context = CreateContext("unknown@example.com", "Unknown Person");

        await events.TokenValidated(context);

        context.Result.Should().BeNull();
        ClaimsPrincipal validatedPrincipal = context.Principal!;
        validatedPrincipal.IsInRole(AppRoles.Pending).Should().BeTrue();
        validatedPrincipal.IsInRole(AppRoles.Employee).Should().BeFalse();
        validatedPrincipal.FindFirstValue(ClaimTypes.NameIdentifier).Should().BeNull();
        validatedPrincipal.FindFirstValue(ClaimTypes.Email).Should().Be("unknown@example.com");
        validatedPrincipal.FindFirstValue(ClaimTypes.Name).Should().Be("Unknown Person");
    }

    [Fact]
    public async Task TokenValidatedRejectsMissingEmailAndUpstreamErrors()
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(System.Net.HttpStatusCode.InternalServerError));
        CloudflareAccessJwtBearerEvents events = CreateEvents(handler);

        TokenValidatedContext upstreamFailureContext = CreateContext("unknown@example.com");
        await events.TokenValidated(upstreamFailureContext);
        upstreamFailureContext.Result!.Failure.Should().BeOfType<AuthenticationFailureException>();

        var noEmailHttpContext = new DefaultHttpContext();
        var scheme = new AuthenticationScheme(
            JwtBearerDefaults.AuthenticationScheme,
            JwtBearerDefaults.AuthenticationScheme,
            typeof(JwtBearerHandler));
        var noEmailContext = new TokenValidatedContext(noEmailHttpContext, scheme, new JwtBearerOptions())
        {
            Principal = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim("name", "No Email")],
                JwtBearerDefaults.AuthenticationScheme))
        };
        await events.TokenValidated(noEmailContext);
        noEmailContext.Result!.Failure.Should().BeOfType<AuthenticationFailureException>();
    }

    private static CloudflareAccessJwtBearerEvents CreateEvents(RecordingHandler handler)
    {
        IConfiguration configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["InternalGateway:Secret"] = "test-secret"
            })
            .Build();
        return new CloudflareAccessJwtBearerEvents(
            new SingleClientFactory(handler),
            configuration,
            NullLogger<CloudflareAccessJwtBearerEvents>.Instance);
    }

    private static TokenValidatedContext CreateContext(string email, string? displayName = null)
    {
        var httpContext = new DefaultHttpContext();
        var scheme = new AuthenticationScheme(
            JwtBearerDefaults.AuthenticationScheme,
            JwtBearerDefaults.AuthenticationScheme,
            typeof(JwtBearerHandler));
        var claims = new List<Claim> { new("email", email), new("external-only", "untrusted") };
        if (!string.IsNullOrWhiteSpace(displayName))
        {
            claims.Add(new("name", displayName));
        }
        var context = new TokenValidatedContext(httpContext, scheme, new JwtBearerOptions())
        {
            Principal = new ClaimsPrincipal(new ClaimsIdentity(
                claims,
                JwtBearerDefaults.AuthenticationScheme))
        };
        return context;
    }

    private sealed class SingleClientFactory(RecordingHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler)
        {
            BaseAddress = new Uri("http://org-service")
        };
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            Requests.Add(request);
            return Task.FromResult(respond(request));
        }
    }

    private sealed class StaticDocumentRetriever(string document) : IDocumentRetriever
    {
        public Task<string> GetDocumentAsync(string address, CancellationToken cancel) => Task.FromResult(document);
    }
}
