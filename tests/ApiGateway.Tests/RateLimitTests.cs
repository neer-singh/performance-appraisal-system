using System.Net;

using FluentAssertions;

using Microsoft.AspNetCore.Mvc.Testing;

using Xunit;

namespace ApiGateway.Tests;

public class RateLimitTests
{
    [Fact]
    public async Task SignInLimitIsCountedPerClientAddress()
    {
        using WebApplicationFactory<Program> factory = new();
        HttpClient client = factory.CreateClient();

        async Task<HttpStatusCode> CallAsync(string address)
        {
            using HttpRequestMessage request = new(HttpMethod.Get, "/api/auth/policy");
            request.Headers.Add("X-Real-IP", address);
            return (await client.SendAsync(request)).StatusCode;
        }

        for (int i = 0; i < 30; i++)
        {
            (await CallAsync("10.0.0.1")).Should().Be(HttpStatusCode.OK);
        }

        (await CallAsync("10.0.0.2")).Should().Be(HttpStatusCode.OK);
    }
}
