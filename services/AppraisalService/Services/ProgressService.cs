using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

/// <summary>One row per person in the viewer's scope showing every step of the cycle, so HR can see who is waiting.</summary>
public sealed class ProgressService(AppraisalDbContext db, IOrgClient orgClient)
{
    public async Task<ServiceResult<List<CycleProgressRowDto>>> GetAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        if (!isAdmin && !Perm.Has(permissions, "goals.review") && !Perm.Has(permissions, "reviews.manage"))
        {
            return new ServiceResult<List<CycleProgressRowDto>>(false, StatusCodes.Status403Forbidden,
                Error: "Only managers and admins can see cycle progress.");
        }

        List<OrgUserDto> people = await orgClient.GetReportingTreeAsync(actorId, cycleId, includeAllForAdmin: isAdmin, ct);
        HashSet<Guid> ids = people.Select(p => p.Id).ToHashSet();

        Dictionary<Guid, GoalPlan> plans = (await db.GoalPlans.AsNoTracking().Where(x => x.CycleId == cycleId).ToListAsync(ct))
            .Where(x => ids.Contains(x.EmployeeId)).GroupBy(x => x.EmployeeId).ToDictionary(g => g.Key, g => g.First());
        Dictionary<Guid, AppraisalReview> reviews = (await db.AppraisalReviews.AsNoTracking().Where(x => x.CycleId == cycleId).ToListAsync(ct))
            .Where(x => ids.Contains(x.EmployeeId)).GroupBy(x => x.EmployeeId).ToDictionary(g => g.Key, g => g.First());
        Dictionary<Guid, IdpPlan> idps = (await db.IdpPlans.AsNoTracking().Where(x => x.CycleId == cycleId).ToListAsync(ct))
            .Where(x => ids.Contains(x.EmployeeId)).GroupBy(x => x.EmployeeId).ToDictionary(g => g.Key, g => g.First());

        List<CycleProgressRowDto> rows = [.. people
            .OrderBy(p => p.DepartmentName).ThenBy(p => p.FullName)
            .Select(p =>
            {
                plans.TryGetValue(p.Id, out GoalPlan? plan);
                reviews.TryGetValue(p.Id, out AppraisalReview? review);
                idps.TryGetValue(p.Id, out IdpPlan? idp);
                string self = review is null || review.Status == AppraisalReviewStatus.NotStarted ? "NotStarted"
                    : review.SelfSubmittedAtUtc is null ? "InProgress" : "Done";
                string idpState = idp is null ? "NotStarted"
                    : idp.ManagerSignedAtUtc is not null ? "SignedOff"
                    : idp.EmployeeSignedAtUtc is not null ? "Signed" : "Draft";
                return new CycleProgressRowDto(
                    p.Id, p.EmployeeCode, p.FullName, p.DepartmentName, p.L1ManagerName,
                    plan?.Status.ToString() ?? "NotStarted",
                    self,
                    review?.L1SubmittedAtUtc is not null,
                    p.L2ManagerId is not null,
                    review?.L2SubmittedAtUtc is not null,
                    review?.CalibratedAtUtc is not null,
                    review?.EmployeeSignedAtUtc is not null,
                    review?.ManagerSignedAtUtc is not null,
                    idpState);
            })];
        return new ServiceResult<List<CycleProgressRowDto>>(true, StatusCodes.Status200OK, rows);
    }
}
