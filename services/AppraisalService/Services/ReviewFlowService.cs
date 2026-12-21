using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

/// <summary>Moves a review backwards (send back), past the self-appraisal (skip), and lists where the team stands.</summary>
public class ReviewFlowService(AppraisalDbContext db, IOrgClient orgClient, IPublishEndpoint publishEndpoint)
{
    private const int MinReason = 5;
    private const int MaxReason = 500;

    public async Task<ServiceResult<List<TeamReviewStatusDto>>> GetTeamAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "reviews.manage"))
        {
            return Fail<List<TeamReviewStatusDto>>(StatusCodes.Status403Forbidden, "You do not have permission to review.");
        }

        List<OrgUserDto> tree = await orgClient.GetReportingTreeAsync(actorId, cycleId, Perm.Has(permissions, "people.read.all"), ct);
        List<Guid> ids = [.. tree.Select(x => x.Id).Where(x => x != actorId)];
        List<TeamReviewStatusDto> rows = await db.AppraisalReviews.AsNoTracking()
            .Where(x => x.CycleId == cycleId && ids.Contains(x.EmployeeId))
            .Select(x => new TeamReviewStatusDto(x.EmployeeId, x.Status.ToString(), x.SelfSkippedReason != null))
            .ToListAsync(ct);
        return new(true, StatusCodes.Status200OK, rows);
    }

    /// <summary>The direct manager or Admin starts the review without a self-appraisal, saying why.</summary>
    public async Task<ServiceResult<ReviewFlowDto>> SkipSelfAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, string correlationId,
        ReviewReasonRequest request, CancellationToken ct)
    {
        string? reason = Clean(request.Reason);
        if (reason is null)
        {
            return ReasonError();
        }

        if (!await ManagesAsync(cycleId, employeeId, actorId, permissions, "L1", ct))
        {
            return Fail<ReviewFlowDto>(StatusCodes.Status403Forbidden, "Only the direct manager can start this review.");
        }

        GoalPlan? plan = await db.GoalPlans.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (plan is null || plan.Status is not (GoalPlanStatus.Approved or GoalPlanStatus.Locked))
        {
            return Fail<ReviewFlowDto>(StatusCodes.Status409Conflict, "Goals must be approved first.");
        }

        AppraisalReview? review = await db.AppraisalReviews.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (review is null)
        {
            review = new AppraisalReview { Id = Guid.NewGuid(), CycleId = cycleId, EmployeeId = employeeId, GoalPlanId = plan.Id };
            db.AppraisalReviews.Add(review);
        }
        else if (review.Status is not (AppraisalReviewStatus.NotStarted or AppraisalReviewStatus.SelfDraft))
        {
            return Fail<ReviewFlowDto>(StatusCodes.Status409Conflict, "The self-appraisal is already submitted.");
        }

        review.Status = AppraisalReviewStatus.SelfSubmitted;
        review.SelfSkippedReason = reason;
        review.UpdatedAtUtc = DateTime.UtcNow;
        Audit(review, actorId, permissions, "SelfAppraisalSkipped", reason, correlationId);
        await db.SaveChangesAsync(ct);
        return Done(review);
    }

    /// <summary>
    /// One step back: a submitted self-appraisal goes back to the employee, a submitted manager review goes back
    /// to the manager, and a finished review goes back to the manager from calibration.
    /// </summary>
    public async Task<ServiceResult<ReviewFlowDto>> SendBackAsync(
        Guid cycleId, Guid employeeId, Guid actorId, string actorName, IReadOnlyCollection<string> permissions,
        string correlationId, ReviewReasonRequest request, CancellationToken ct)
    {
        string? reason = Clean(request.Reason);
        if (reason is null)
        {
            return ReasonError();
        }

        AppraisalReview? review = await db.AppraisalReviews.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (review is null)
        {
            return Fail<ReviewFlowDto>(StatusCodes.Status404NotFound, "There is no review to send back.");
        }

        bool allowed;
        AppraisalReviewStatus target;
        switch (review.Status)
        {
            case AppraisalReviewStatus.SelfSubmitted when review.SelfSkippedReason is null:
                allowed = await ManagesAsync(cycleId, employeeId, actorId, permissions, "L1", ct);
                target = AppraisalReviewStatus.SelfDraft;
                break;
            case AppraisalReviewStatus.L1Submitted:
                allowed = await ManagesAsync(cycleId, employeeId, actorId, permissions, "L2", ct);
                target = AppraisalReviewStatus.SelfSubmitted;
                break;
            case AppraisalReviewStatus.L2Submitted:
                allowed = actorId != employeeId && Perm.Has(permissions, "calibration.manage");
                target = AppraisalReviewStatus.SelfSubmitted;
                break;
            default:
                return Fail<ReviewFlowDto>(StatusCodes.Status409Conflict, "This review cannot be sent back now.");
        }

        if (!allowed)
        {
            return Fail<ReviewFlowDto>(StatusCodes.Status403Forbidden, "You cannot send this review back.");
        }

        review.Status = target;
        review.ReturnReason = reason;
        review.ReturnedByName = actorName;
        review.UpdatedAtUtc = DateTime.UtcNow;
        if (target == AppraisalReviewStatus.SelfDraft)
        {
            review.SelfSubmittedAtUtc = null;
        }
        else
        {
            review.L1SubmittedAtUtc = null;
            review.L2SubmittedAtUtc = null;
            review.ManagerSignedAtUtc = null;
            review.ManagerSignedById = null;
        }

        Audit(review, actorId, permissions, "ReviewSentBack", reason, correlationId);
        OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
        OrgUserDto? recipient = employee;
        if (target != AppraisalReviewStatus.SelfDraft && employee?.L1ManagerId is Guid managerId)
        {
            recipient = await orgClient.GetUserAsync(managerId, ct);
        }

        Guid corr = Guid.TryParse(correlationId, out Guid cid) ? cid : Guid.NewGuid();
        await NotificationHelper.SendAsync(
            publishEndpoint,
            recipient?.Email,
            recipient?.FullName,
            target == AppraisalReviewStatus.SelfDraft ? "SelfReviewSentBack" : "ReviewSentBack",
            target == AppraisalReviewStatus.SelfDraft
                ? "[Appraisal] Your self-appraisal was sent back to you"
                : "[Appraisal] A review was sent back to you",
            "Review Sent Back",
            target == AppraisalReviewStatus.SelfDraft
                ? $"{actorName} sent back your self-appraisal: {reason}"
                : $"{actorName} sent back the review of {employee?.FullName}: {reason}",
            corr,
            ct);
        await db.SaveChangesAsync(ct);
        return Done(review);
    }

    private async Task<bool> ManagesAsync(Guid cycleId, Guid employeeId, Guid actorId,
        IReadOnlyCollection<string> permissions, string level, CancellationToken ct)
    {
        if (actorId == employeeId || !Perm.Has(permissions, "reviews.manage"))
        {
            return false;
        }

        if (Perm.Has(permissions, "people.read.all"))
        {
            return true;
        }

        CanManageDto relationship = await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relationship.CanManage && string.Equals(relationship.Relationship, level, StringComparison.OrdinalIgnoreCase);
    }

    private void Audit(AppraisalReview review, Guid actorId, IReadOnlyCollection<string> permissions, string action,
        string reason, string correlationId) => db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = Perm.Label(permissions),
            Action = action,
            EntityType = nameof(AppraisalReview),
            EntityId = review.Id,
            CycleId = review.CycleId,
            EmployeeId = review.EmployeeId,
            AfterJson = JsonSerializer.Serialize(new { Status = review.Status.ToString() }),
            Reason = reason,
            CorrelationId = correlationId
        });

    private static string? Clean(string? reason) =>
        reason?.Trim() is { Length: >= MinReason and <= MaxReason } text ? text : null;

    private static ServiceResult<ReviewFlowDto> ReasonError() =>
        Fail<ReviewFlowDto>(StatusCodes.Status400BadRequest, $"Give a reason of {MinReason} to {MaxReason} characters.");

    private static ServiceResult<ReviewFlowDto> Done(AppraisalReview review) =>
        new(true, StatusCodes.Status200OK, new ReviewFlowDto(review.EmployeeId, review.Status.ToString()));

    private static ServiceResult<T> Fail<T>(int status, string message) => new(false, status, Error: message);
}
