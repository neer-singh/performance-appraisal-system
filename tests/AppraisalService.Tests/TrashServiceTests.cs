using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Tests;

public class TrashServiceTests
{
    private static readonly Guid Cycle = Guid.NewGuid();
    private static readonly Guid Person = Guid.NewGuid();
    private static readonly Guid Admin = Guid.NewGuid();

    [Fact]
    public async Task AdminDeletesAGoalWithItsRatingsAndRestoresIt()
    {
        DbContextOptions<AppraisalDbContext> options = new DbContextOptionsBuilder<AppraisalDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var kraId = Guid.NewGuid();
        await using (var seed = new AppraisalDbContext(options))
        {
            var plan = new GoalPlan { Id = Guid.NewGuid(), CycleId = Cycle, EmployeeId = Person };
            plan.Kras.Add(new Kra { Id = kraId, GoalPlanId = plan.Id, Title = "Old wiki", Kpis = [new Kpi { Id = Guid.NewGuid(), KraId = kraId, MetricName = "Pages" }] });
            seed.GoalPlans.Add(plan);
            seed.ManagerKraRatings.Add(new ManagerKraRating { Id = Guid.NewGuid(), AppraisalReviewId = Guid.NewGuid(), KraId = kraId, Score = 4 });
            await seed.SaveChangesAsync();
        }

        IReadOnlyCollection<string> admin = PermissionCatalog.Defaults(AppRoles.Admin);
        async Task<T> Run<T>(Func<TrashService, Task<T>> action)
        {
            await using var db = new AppraisalDbContext(options);
            return await action(new TrashService(db, new FakeOrgClient()));
        }

        (await Run(s => s.ItemsAsync(Cycle, "goal", Admin, admin, default))).Data.Should().ContainSingle();
        (await Run(s => s.ItemsAsync(Cycle, "goal", Person, admin, default))).Data.Should().BeEmpty();
        (await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", PermissionCatalog.Defaults(AppRoles.Manager), "c", new("goal", kraId, "Added twice"), default))).StatusCode.Should().Be(403);
        (await Run(s => s.DeleteAsync(Cycle, Person, "Self", admin, "c", new("goal", kraId, "Added twice"), default))).StatusCode.Should().Be(403);
        (await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", admin, "c", new("goal", kraId, "no"), default))).StatusCode.Should().Be(400);

        ServiceResult<DeletedRecordDto> gone = await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", admin, "c", new("goal", kraId, "Added twice"), default));
        gone.Success.Should().BeTrue();
        await using (var check = new AppraisalDbContext(options))
        {
            (await check.Kras.CountAsync()).Should().Be(0);
            (await check.ManagerKraRatings.CountAsync()).Should().Be(0);
        }

        (await Run(s => s.ListAsync(Cycle, admin, default))).Data.Should().ContainSingle(x => x.Reason == "Added twice");
        await using (var db = new AppraisalDbContext(options))
        {
            var closed = new TrashService(db, new FakeOrgClient { CycleStatus = "Closed" });
            (await closed.RestoreAsync(gone.Data!.Id, Admin, admin, "c", default)).StatusCode.Should().Be(409);
        }

        (await Run(s => s.RestoreAsync(gone.Data!.Id, Admin, admin, "c", default))).Success.Should().BeTrue();
        await using (var check = new AppraisalDbContext(options))
        {
            (await check.Kras.Include(k => k.Kpis).SingleAsync()).Kpis.Should().ContainSingle();
            (await check.ManagerKraRatings.CountAsync()).Should().Be(1);
        }

        (await Run(s => s.ListAsync(Cycle, admin, default))).Data.Should().BeEmpty();
        (await Run(s => s.RestoreAsync(gone.Data!.Id, Admin, admin, "c", default))).StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task EveryKindOfRecordCanBeDeletedAndRestoredByAnAdminOnly()
    {
        DbContextOptions<AppraisalDbContext> options = new DbContextOptionsBuilder<AppraisalDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var ids = new Dictionary<string, Guid>();
        await using (var seed = new AppraisalDbContext(options))
        {
            Guid Keep(string kind) => ids[kind] = Guid.NewGuid();
            seed.AppraisalReviews.Add(new AppraisalReview { Id = Keep("review"), CycleId = Cycle, EmployeeId = Person, GoalPlanId = Guid.NewGuid() });
            seed.CalibrationAdjustments.Add(new CalibrationAdjustment { Id = Keep("rating"), CycleId = Cycle, EmployeeId = Person, Rating = 3 });
            seed.FeedbackRequests.Add(new FeedbackRequest { Id = Keep("feedback"), CycleId = Cycle, EmployeeId = Person });
            seed.IdpPlans.Add(new IdpPlan { Id = Keep("idp"), CycleId = Cycle, EmployeeId = Person });
            seed.CompensationRecommendations.Add(new CompensationRecommendation { Id = Keep("pay"), CycleId = Cycle, EmployeeId = Person, IncrementPercent = 5 });
            seed.PipPlans.Add(new PipPlan { Id = Keep("pip"), CycleId = Cycle, EmployeeId = Person, Goal = "Fewer defects" });
            await seed.SaveChangesAsync();
        }

        IReadOnlyCollection<string> admin = PermissionCatalog.Defaults(AppRoles.Admin);
        IReadOnlyCollection<string> manager = PermissionCatalog.Defaults(AppRoles.Manager);
        async Task<T> Run<T>(Func<TrashService, Task<T>> action)
        {
            await using var db = new AppraisalDbContext(options);
            return await action(new TrashService(db, new FakeOrgClient()));
        }

        (await Run(s => s.ItemsAsync(Cycle, "pay", Admin, manager, default))).StatusCode.Should().Be(403);
        (await Run(s => s.ItemsAsync(Cycle, "nothing", Admin, admin, default))).StatusCode.Should().Be(400);
        (await Run(s => s.ListAsync(Cycle, manager, default))).StatusCode.Should().Be(403);
        (await Run(s => s.RestoreAsync(Guid.NewGuid(), Admin, manager, "c", default))).StatusCode.Should().Be(403);
        (await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", admin, "c", new("nothing", Guid.NewGuid(), "Testing it"), default))).StatusCode.Should().Be(400);
        (await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", admin, "c", new("pay", Guid.NewGuid(), "Testing it"), default))).StatusCode.Should().Be(404);

        foreach ((string kind, Guid id) in ids)
        {
            (await Run(s => s.ItemsAsync(Cycle, kind, Admin, admin, default))).Data.Should().ContainSingle(x => x.Id == id);
            ServiceResult<DeletedRecordDto> gone = await Run(s => s.DeleteAsync(Cycle, Admin, "Anita", admin, "c", new(kind, id, "Testing it"), default));
            gone.Success.Should().BeTrue(kind);
            (await Run(s => s.ItemsAsync(Cycle, kind, Admin, admin, default))).Data.Should().BeEmpty();
            (await Run(s => s.RestoreAsync(gone.Data!.Id, Person, admin, "c", default))).StatusCode.Should().Be(403);
            (await Run(s => s.RestoreAsync(gone.Data!.Id, Admin, admin, "c", default))).Success.Should().BeTrue(kind);
            (await Run(s => s.ItemsAsync(Cycle, kind, Admin, admin, default))).Data.Should().ContainSingle(x => x.Id == id);
        }
    }
}
