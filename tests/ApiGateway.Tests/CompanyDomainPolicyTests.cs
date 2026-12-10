using ApiGateway.Security;
using FluentAssertions;

namespace ApiGateway.Tests;

public class CompanyDomainPolicyTests
{
    private static readonly string[] AllowedDomains = ["andotech.com", "andortech.com"];

    [Theory]
    [InlineData("niraj.l1@andotech.com", null, true)]
    [InlineData("PRANGYA@ANDORTECH.COM", "andortech.com", true)]
    [InlineData("aarav@andotech.com", "andotech.com", true)]
    [InlineData("personal@gmail.com", null, false)]
    [InlineData("user@andotech.com", "gmail.com", false)]
    [InlineData("attacker@evil-andotech.com", null, false)]
    [InlineData("", null, false)]
    [InlineData(null, null, false)]
    public void IsAllowedCompanyUser_EnforcesAndotechDomains(string? email, string? hostedDomain, bool expected)
    {
        CompanyDomainMiddleware.IsAllowedCompanyUser(email, hostedDomain, AllowedDomains)
            .Should().Be(expected);
    }

    [Theory]
    [InlineData("niraj@andortech.com", "tenant-andortech-123", true)]
    [InlineData("niraj@andortech.com", "tenant-foreign-999", false)]
    public void IsAllowedCompanyUser_EnforcesMicrosoftEntraTenantId(string email, string tenantId, bool expected)
    {
        CompanyDomainMiddleware.IsAllowedCompanyUser(
                email, null, AllowedDomains, tenantId, ["tenant-andortech-123"])
            .Should().Be(expected);
    }
}
