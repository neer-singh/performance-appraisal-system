using System.Security.Claims;

using ApiGateway.Security;

using Contracts.Security;

using FluentAssertions;

namespace ApiGateway.Tests;

public class PluggableIdentityTests
{
    [Fact]
    public void BuildClaims_GrantsEmployeeCapabilityToManagerAndAdmin()
    {
        var manager = new ResolvedIdentity
        {
            Id = Guid.NewGuid(),
            FullName = "Niraj Singh",
            Email = "niraj@andortech.com",
            Role = AppRoles.Manager
        };

        List<Claim> claims = PluggableIdentityHandler.BuildClaims(manager);
        claims.Where(c => c.Type == ClaimTypes.Role).Select(c => c.Value)
            .Should().BeEquivalentTo([AppRoles.Manager, AppRoles.Employee]);
    }

    [Fact]
    public void BuildClaims_KeepsSingleEmployeeRoleForEmployee()
    {
        var emp = new ResolvedIdentity
        {
            Id = Guid.NewGuid(),
            FullName = "Aarav Mehta",
            Email = "aarav@andortech.com",
            Role = AppRoles.Employee
        };

        List<Claim> claims = PluggableIdentityHandler.BuildClaims(emp);
        claims.Where(c => c.Type == ClaimTypes.Role).Select(c => c.Value)
            .Should().BeEquivalentTo([AppRoles.Employee]);
    }
}
