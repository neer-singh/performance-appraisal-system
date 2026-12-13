using System.Net;
using System.Net.Http.Json;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace ApiGateway.Tests;

public class HeaderUserIdentityResolverTests
{
    [Fact]
    public async Task ResolveAsync_ReturnsNullForMissingOrMalformedUserIdWithoutCallingOrganizationService()
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK));
        HeaderUserIdentityResolver resolver = CreateResolver(handler);
        HttpRequest request = new DefaultHttpContext().Request;

        (await resolver.ResolveAsync(request)).Should().BeNull();
        request.Headers[InternalHeaders.DevUserId] = "not-a-guid";
        (await resolver.ResolveAsync(request)).Should().BeNull();
        handler.Requests.Should().BeEmpty();
    }

    [Fact]
    public async Task ResolveAsync_UsesNotificationQueryFallbackOnlyInHardcodedSwitcherMode()
    {
        var userId = Guid.NewGuid();
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = JsonContent.Create(new ResolvedIdentity { Id = userId, FullName = "Aarav", Email = "aarav@example.com" })
        });
        HeaderUserIdentityResolver resolver = CreateResolver(handler, authMode: "HardcodedSwitcher");
        HttpRequest request = new DefaultHttpContext().Request;
        request.Path = "/api/notifications/inbox";
        request.QueryString = new QueryString($"?devUserId={userId}");

        (await resolver.ResolveAsync(request))!.Id.Should().Be(userId);
        handler.Requests.Should().ContainSingle();
    }

    [Theory]
    [InlineData("Entra", "/api/notifications/inbox")]
    [InlineData("HardcodedSwitcher", "/api/goals")]
    public async Task ResolveAsync_DoesNotUseQueryFallbackOutsideNotificationSwitcher(string authMode, string path)
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK));
        HeaderUserIdentityResolver resolver = CreateResolver(handler, authMode);
        HttpRequest request = new DefaultHttpContext().Request;
        request.Path = path;
        request.QueryString = new QueryString($"?devUserId={Guid.NewGuid()}");

        (await resolver.ResolveAsync(request)).Should().BeNull();
        handler.Requests.Should().BeEmpty();
    }

    [Fact]
    public async Task ResolveAsync_RequestsIdentityWithGatewaySecretAndParsesResponse()
    {
        var userId = Guid.NewGuid();
        var identity = new ResolvedIdentity
        {
            Id = userId,
            FullName = "Niraj Singh",
            Email = "niraj@example.com",
            Role = AppRoles.Manager
        };
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = JsonContent.Create(identity)
        });
        HeaderUserIdentityResolver resolver = CreateResolver(handler);
        HttpRequest request = new DefaultHttpContext().Request;
        request.Headers[InternalHeaders.DevUserId] = userId.ToString();

        ResolvedIdentity? resolved = await resolver.ResolveAsync(request);

        resolved.Should().BeEquivalentTo(identity);
        HttpRequestMessage sent = handler.Requests.Should().ContainSingle().Which;
        sent.Method.Should().Be(HttpMethod.Get);
        sent.RequestUri!.PathAndQuery.Should().Be($"/internal/users/{userId}");
        sent.Headers.GetValues(InternalHeaders.GatewaySecret).Should().ContainSingle().Which.Should().Be("test-secret");
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    public async Task ResolveAsync_ReturnsNullWhenOrganizationServiceRejectsLookup(HttpStatusCode status)
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(status));
        HeaderUserIdentityResolver resolver = CreateResolver(handler);
        HttpRequest request = new DefaultHttpContext().Request;
        request.Headers[InternalHeaders.DevUserId] = Guid.NewGuid().ToString();

        (await resolver.ResolveAsync(request)).Should().BeNull();
    }

    [Fact]
    public async Task ResolveAsync_RequiresInternalGatewaySecretOnlyForValidIdentityLookup()
    {
        var handler = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.OK));
        HeaderUserIdentityResolver resolver = CreateResolver(handler, includeSecret: false);
        HttpRequest request = new DefaultHttpContext().Request;
        request.Headers[InternalHeaders.DevUserId] = Guid.NewGuid().ToString();

        Func<Task> act = () => resolver.ResolveAsync(request);

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("InternalGateway:Secret missing");
    }

    private static HeaderUserIdentityResolver CreateResolver(
        RecordingHandler handler,
        string? authMode = null,
        bool includeSecret = true)
    {
        var settings = new Dictionary<string, string?>();
        if (authMode is not null)
        {
            settings["AuthMode"] = authMode;
        }
        if (includeSecret)
        {
            settings["InternalGateway:Secret"] = "test-secret";
        }

        IConfiguration configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        return new HeaderUserIdentityResolver(
            new SingleClientFactory(handler),
            configuration);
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

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            return Task.FromResult(respond(request));
        }
    }
}
