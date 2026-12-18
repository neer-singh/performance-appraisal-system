using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Services;

using Contracts.Security;

using FluentAssertions;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace AppraisalService.Tests;

public class AppraisalInputValidationTests
{
    [Fact]
    public async Task SaveSelfDraft_RejectsOversizedAchievementSummaryBeforePersistence()
    {
        var employeeId = Guid.NewGuid();
        using var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var service = new AppraisalReviewService(db, new FakeOrgClient(), new ConfigurationBuilder().Build());
        var request = new SaveSelfAppraisalRequest([
            new GoalSelfRatingInput(Guid.NewGuid(), new string('x', 4001), null, 3)
        ]);

        ServiceResult<AppraisalReviewDto> result = await service.SaveSelfDraftAsync(
            Guid.NewGuid(), employeeId, employeeId, AppRoles.Employee, "", request, default);

        result.StatusCode.Should().Be(400);
    }

    [Fact]
    public async Task SubmitManagerReview_RejectsOversizedCommentsBeforePersistence()
    {
        using var db = new AppraisalDbContext(new DbContextOptionsBuilder<AppraisalDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var service = new AppraisalReviewService(db, new FakeOrgClient(), new ConfigurationBuilder().Build());
        var request = new SubmitManagerReviewRequest(
            [new ManagerKraRatingInput(Guid.NewGuid(), 3, new string('x', 2001))],
            [],
            null,
            null,
            null);

        ServiceResult<AppraisalReviewDto> result = await service.SubmitManagerReviewAsync(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), PermissionCatalog.Defaults(AppRoles.Manager), "", ReviewLevel.L1, request, default);

        result.StatusCode.Should().Be(400);
    }
}
