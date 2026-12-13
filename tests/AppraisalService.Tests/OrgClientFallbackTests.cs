using System.Net;
using System.Text;

using AppraisalService.Services;

using FluentAssertions;

using Microsoft.Extensions.Configuration;

namespace AppraisalService.Tests;

public class OrgClientFallbackTests
{
    private static OrgClient Client(HttpStatusCode status, string body) => new(
        new HttpClient(new FixedHandler(status, body)) { BaseAddress = new Uri("http://org-service:8080") },
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["InternalGateway:Secret"] = "test-secret"
        }).Build());

    [Fact]
    public async Task NullJsonBodiesFallBackToSafeDefaults()
    {
        OrgClient client = Client(HttpStatusCode.OK, "null");

        CanManageDto canManage = await client.CanManageAsync(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        List<OrgUserDto> tree = await client.GetReportingTreeAsync(Guid.NewGuid(), Guid.NewGuid(), includeAllForAdmin: true);

        canManage.Should().Be(new CanManageDto(false, "None"));
        tree.Should().BeEmpty();
    }

    [Fact]
    public async Task DepartmentLookupThrowsOnServerErrorsButNotOnMissing()
    {
        (await Client(HttpStatusCode.NotFound, "").GetDepartmentAsync(Guid.NewGuid())).Should().BeNull();

        Func<Task> act = () => Client(HttpStatusCode.InternalServerError, "").GetDepartmentAsync(Guid.NewGuid());
        await act.Should().ThrowAsync<HttpRequestException>();
    }

    private sealed class FixedHandler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(status)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json")
            });
    }
}
