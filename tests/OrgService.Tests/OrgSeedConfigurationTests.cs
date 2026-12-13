using FluentAssertions;

using Microsoft.EntityFrameworkCore;

using OrgService.Data;
using OrgService.Domain;

namespace OrgService.Tests;

public class OrgSeedConfigurationTests
{
    [Fact]
    public async Task SeedAsyncUsesConfiguredAdministratorIdentityForFreshAndExistingDemoData()
    {
        DbContextOptions<OrgDbContext> options = new DbContextOptionsBuilder<OrgDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var db = new OrgDbContext(options);

        await OrgSeedData.SeedAsync(db);
        await OrgSeedData.SeedAsync(db, adminEmail: "Demo.Admin@Example.com", adminName: "Demo Administrator");

        Employee admin = await db.Employees.SingleAsync(employee => employee.Id == OrgSeedData.AdminPrangyaId);
        admin.Email.Should().Be("demo.admin@example.com");
        admin.FullName.Should().Be("Demo Administrator");
    }

    [Fact]
    public async Task SeedAsyncRejectsAdministratorEmailAlreadyAssignedToAnotherEmployee()
    {
        DbContextOptions<OrgDbContext> options = new DbContextOptionsBuilder<OrgDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var db = new OrgDbContext(options);
        await OrgSeedData.SeedAsync(db);

        Func<Task> act = () => OrgSeedData.SeedAsync(db, adminEmail: "aarav@andortech.com");

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("DemoSeed:AdminEmail is already assigned to another employee.");
    }
}
