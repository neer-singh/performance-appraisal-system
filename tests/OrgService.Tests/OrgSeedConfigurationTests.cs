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

        Func<Task> act = () => OrgSeedData.SeedAsync(db, adminEmail: "rakesh@andortech.com");

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("DemoSeed:AdminEmail is already assigned to another employee.");
    }

    [Fact]
    public async Task SeedAsyncBringsAnOlderDemoDatabaseInLineWithTheRoster()
    {
        DbContextOptions<OrgDbContext> options = new DbContextOptionsBuilder<OrgDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var db = new OrgDbContext(options);
        await OrgSeedData.SeedAsync(db);

        // Simulate the previous five-person demo: old names, Niraj on the 202 row, no 206/207 rows.
        Employee oldNiraj = await db.Employees.SingleAsync(e => e.Id == OrgSeedData.MgrShrikanthId);
        oldNiraj.FullName = "Niraj Singh";
        oldNiraj.Email = "niraj@andortech.com";
        Employee admin = await db.Employees.SingleAsync(e => e.Id == OrgSeedData.AdminPrangyaId);
        admin.FullName = "Prangya Mishra";
        Employee oldPriya = await db.Employees.SingleAsync(e => e.Id == OrgSeedData.EmpReshmaId);
        oldPriya.L1ManagerId = OrgSeedData.MgrSwopnaId;
        db.Employees.RemoveRange(db.Employees.Where(e => e.Id == OrgSeedData.AdminNirajId || e.Id == OrgSeedData.MgrKaruneshId));
        db.CycleEmployeeSnapshots.RemoveRange(db.CycleEmployeeSnapshots.Where(s =>
            s.EmployeeId == OrgSeedData.AdminNirajId || s.EmployeeId == OrgSeedData.MgrKaruneshId || s.EmployeeId == OrgSeedData.EmpReshmaId));
        await db.SaveChangesAsync();

        await OrgSeedData.SeedAsync(db);

        List<Employee> people = await db.Employees.ToListAsync();
        people.Should().HaveCount(7);
        people.Single(e => e.Id == OrgSeedData.MgrShrikanthId).Email.Should().Be("shrikanth@andortech.com");
        people.Single(e => e.Id == OrgSeedData.AdminNirajId).Email.Should().Be("niraj@andortech.com");
        people.Single(e => e.Id == OrgSeedData.AdminPrangyaId).FullName.Should().Be("Prangya Priyadarshini");
        people.Single(e => e.Id == OrgSeedData.EmpReshmaId).L1ManagerId.Should().Be(OrgSeedData.MgrKaruneshId);
        CycleEmployeeSnapshot reshma = await db.CycleEmployeeSnapshots
            .SingleAsync(s => s.CycleId == OrgSeedData.ActiveCycleId && s.EmployeeId == OrgSeedData.EmpReshmaId);
        reshma.L1ManagerId.Should().Be(OrgSeedData.MgrKaruneshId);
        (await db.CycleEmployeeSnapshots.CountAsync(s => s.CycleId == OrgSeedData.ActiveCycleId)).Should().Be(7);
    }

    [Fact]
    public void RosterMatchesTheAgreedOrgChart()
    {
        List<Employee> roster = OrgSeedData.BuildRoster();
        Employee Person(string email) => roster.Single(e => e.Email == email);

        Person("niraj@andortech.com").Role.Should().Be("Admin");
        Person("prangya@andortech.com").Role.Should().Be("Admin");
        Person("shrikanth@andortech.com").L1ManagerId.Should().Be(OrgSeedData.AdminPrangyaId);
        Person("swopna@andortech.com").L2ManagerId.Should().Be(OrgSeedData.AdminPrangyaId);
        Person("swopna@andortech.com").L1ManagerId.Should().Be(OrgSeedData.MgrShrikanthId);
        Person("rakesh@andortech.com").L1ManagerId.Should().Be(OrgSeedData.MgrSwopnaId);
        Person("karunesh@andortech.com").L1ManagerId.Should().Be(OrgSeedData.AdminPrangyaId);
        Person("reshma@andortech.com").L1ManagerId.Should().Be(OrgSeedData.MgrKaruneshId);
    }
}
