using System.Net;
using System.Net.Http.Json;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Hosting;

using OrgService;
using OrgService.Data;
using OrgService.Services;

using Xunit;

namespace OrgService.Tests;

public class PermissionTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    [Fact]
    public void AdminHoldsEveryKeyAndOthersOnlyTheirDefaultsPlusExtras()
    {
        PermissionCatalog.Defaults(AppRoles.Admin).Should().BeEquivalentTo(PermissionCatalog.All);
        PermissionCatalog.Defaults(AppRoles.Employee).Should().Contain("kpi.edit").And.NotContain("analytics.read");
        PermissionCatalog.Defaults(AppRoles.Pending).Should().BeEmpty();
        PermissionCatalog.Effective(AppRoles.Employee, ["analytics.read"]).Should().Contain("analytics.read");
    }

    [Fact]
    public async Task FeatureStatusComesFromSettingsAndAnUnknownValueMeansWorking()
    {
        HttpClient client = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Features:Reports", "comingsoon");
            builder.UseSetting("Features:Exports", "nonsense");
        }).CreateClient();
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/org/features");
        request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");

        string body = await (await client.SendAsync(request)).Content.ReadAsStringAsync();

        body.Should().Contain("ComingSoon").And.Contain("Working");

        // A change made without a signed-in actor is still saved and returned.
        var save = new HttpRequestMessage(HttpMethod.Put, $"/api/org/admin/users/{OrgSeedData.EmpRakeshId}/permissions")
        {
            Content = JsonContent.Create(new { extra = new[] { "analytics.read" } })
        };
        save.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
        save.Headers.Add(InternalHeaders.UserPermissions, "users.manage");
        (await client.SendAsync(save)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UnknownUserGetsNoKeysAndManagingKeysComeFromTheForwardedPermissions()
    {
        HttpClient client = factory.CreateClient();

        static HttpRequestMessage Send(string url, string? permissions)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
            request.Headers.Add(InternalHeaders.UserId, Guid.NewGuid().ToString());
            if (permissions is not null)
            {
                request.Headers.Add(InternalHeaders.UserPermissions, permissions);
            }

            return request;
        }

        PermissionKeysDto? mine = await (await client.SendAsync(Send("/api/org/me/permissions", null)))
            .Content.ReadFromJsonAsync<PermissionKeysDto>();
        mine!.Permissions.Should().BeEmpty();

        string url = $"/api/org/admin/users/{Guid.NewGuid()}/permissions";
        (await client.SendAsync(Send(url, "goals.read"))).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.SendAsync(Send(url, "users.manage"))).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
