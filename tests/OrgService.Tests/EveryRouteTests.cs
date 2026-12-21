using System.Text;

using Contracts.Security;

using FluentAssertions;

using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

using OrgService.Data;

using Xunit;

namespace OrgService.Tests;

/// <summary>Every API route, as every role, with missing and unknown values: it may refuse, but never crash.</summary>
public class EveryRouteTests(OrgApiFactory factory) : IClassFixture<OrgApiFactory>
{
    [Fact]
    public async Task NoRouteCrashesOnEmptyOrUnknownInput()
    {
        HttpClient client = factory.CreateClient();
        List<RouteEndpoint> routes = [.. factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>().Where(x => x.RoutePattern.RawText!.StartsWith("/api/", StringComparison.Ordinal))
            .OrderBy(x => x.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods[0] == "DELETE")];
        routes.Should().NotBeEmpty();
        Guid[] people = [OrgSeedData.EmpRakeshId, OrgSeedData.MgrSwopnaId, Guid.NewGuid()];
        (Guid Actor, string Role)[] actors = [(OrgSeedData.AdminPrangyaId, AppRoles.Admin), (OrgSeedData.MgrSwopnaId, AppRoles.Manager), (OrgSeedData.EmpRakeshId, AppRoles.Employee)];
        List<string> crashed = [];

        foreach (RouteEndpoint route in routes)
        {
            string method = route.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods[0] ?? "GET";
            foreach ((Guid actor, string role) in actors)
            {
                foreach (Guid person in people)
                {
                    foreach (string? body in method == "GET" ? [null] : new[] { "{}", "", """{"extra":null}""", """{"extra":["not.a.permission"]}""", """{"extra":[]}""", """{"rows":[{}]}""", """{"reason":"Testing it","kind":"person"}""" })
                    {
                        string url = string.Join('/', route.RoutePattern.RawText!.Split('/').Select(part => part switch
                        {
                            "{cycleId:guid}" => OrgSeedData.ActiveCycleId.ToString(),
                            "{id:guid}" or "{employeeId:guid}" or "{empId:guid}" => person.ToString(),
                            _ when part.StartsWith('{') => Guid.NewGuid().ToString(),
                            _ => part
                        }));
                        using var request = new HttpRequestMessage(new HttpMethod(method), url);
                        request.Headers.Add(InternalHeaders.GatewaySecret, "test-secret");
                        request.Headers.Add(InternalHeaders.UserId, actor.ToString());
                        request.Headers.Add(InternalHeaders.UserRoles, role);
                        request.Headers.Add(InternalHeaders.UserPermissions, string.Join(",", PermissionCatalog.Defaults(role)));
                        request.Headers.Add(InternalHeaders.UserName, "Tester");
                        if (body is not null)
                        {
                            request.Content = new StringContent(body, Encoding.UTF8, "application/json");
                        }

                        HttpResponseMessage response = await client.SendAsync(request);
                        if ((int)response.StatusCode >= 500)
                        {
                            crashed.Add($"{method} {route.RoutePattern.RawText} as {role}: {(int)response.StatusCode}");
                        }
                    }
                }
            }
        }

        crashed.Distinct().Should().BeEmpty();
    }
}
