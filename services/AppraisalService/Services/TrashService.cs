using System.Text.Json;
using System.Text.Json.Serialization;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

/// <summary>
/// An Admin deletes a record with a reason and can restore it. The rows are copied into deleted_records and
/// removed, so no other query has to know about deletion. Nobody may delete or restore their own record.
/// </summary>
public sealed class TrashService(AppraisalDbContext db, IOrgClient org)
{
    private static readonly JsonSerializerOptions Json = new() { ReferenceHandler = ReferenceHandler.IgnoreCycles };

    private static readonly Dictionary<string, string> Kinds = new(StringComparer.OrdinalIgnoreCase)
    {
        ["goal"] = "Goal",
        ["review"] = "Review",
        ["rating"] = "Rating",
        ["feedback"] = "Feedback",
        ["idp"] = "Development plan",
        ["pay"] = "Pay",
        ["pip"] = "Improvement plan"
    };

    private sealed class Bundle
    {
        public List<Kra> Goals { get; set; } = [];
        public List<GoalSelfRating> SelfRatings { get; set; } = [];
        public List<ManagerKraRating> ManagerRatings { get; set; } = [];
        public List<AppraisalReview> Reviews { get; set; } = [];
        public List<CalibrationAdjustment> Ratings { get; set; } = [];
        public List<FeedbackRequest> Feedback { get; set; } = [];
        public List<IdpPlan> Idps { get; set; } = [];
        public List<CompensationRecommendation> Pay { get; set; } = [];
        public List<PipPlan> Pips { get; set; } = [];
        public List<PipCheckIn> CheckIns { get; set; } = [];
    }

    private sealed record Found(Guid Id, Guid EmployeeId, string Title);

    public async Task<ServiceResult<List<TrashItemDto>>> ItemsAsync(
        Guid cycleId, string kind, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return Fail<List<TrashItemDto>>(StatusCodes.Status403Forbidden, "Only an Admin can delete records.");
        }

        if (!Kinds.ContainsKey(kind))
        {
            return Fail<List<TrashItemDto>>(StatusCodes.Status400BadRequest, "Unknown kind of record.");
        }

        List<Found> found = await FindAsync(cycleId, kind.ToLowerInvariant(), ct);
        Dictionary<Guid, string> names = [];
        List<TrashItemDto> items = [];
        foreach (Found item in found.Where(x => x.EmployeeId != actorId))
        {
            if (!names.TryGetValue(item.EmployeeId, out string? name))
            {
                name = (await org.GetUserAsync(item.EmployeeId, ct))?.FullName ?? "Unknown person";
                names[item.EmployeeId] = name;
            }

            items.Add(new TrashItemDto(item.Id, string.IsNullOrEmpty(item.Title) ? name : $"{item.Title} — {name}"));
        }

        return Ok(items.OrderBy(x => x.Label, StringComparer.OrdinalIgnoreCase).ToList());
    }

    public async Task<ServiceResult<List<DeletedRecordDto>>> ListAsync(
        Guid cycleId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return Fail<List<DeletedRecordDto>>(StatusCodes.Status403Forbidden, "Only an Admin can see deleted records.");
        }

        List<DeletedRecord> rows = await db.DeletedRecords.AsNoTracking()
            .Where(x => x.CycleId == cycleId && x.RestoredAtUtc == null)
            .OrderByDescending(x => x.DeletedAtUtc).ToListAsync(ct);
        return Ok(rows.Select(ToDto).ToList());
    }

    public async Task<ServiceResult<DeletedRecordDto>> DeleteAsync(
        Guid cycleId, Guid actorId, string actorName, IReadOnlyCollection<string> permissions,
        string correlationId, DeleteRecordRequest request, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status403Forbidden, "Only an Admin can delete records.");
        }

        string kind = request.Kind?.ToLowerInvariant() ?? string.Empty;
        string reason = request.Reason?.Trim() ?? string.Empty;
        if (!Kinds.TryGetValue(kind, out string? kindName))
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status400BadRequest, "Unknown kind of record.");
        }

        if (reason.Length is < 5 or > 500)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status400BadRequest, "Give a reason of 5 to 500 characters.");
        }

        Found? item = (await FindAsync(cycleId, kind, ct)).FirstOrDefault(x => x.Id == request.ItemId);
        if (item is null)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status404NotFound, "That record was not found.");
        }

        if (item.EmployeeId == actorId)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status403Forbidden, "You cannot delete your own record.");
        }

        Bundle snapshot = await LoadAsync(kind, item.Id, tracked: false, ct);
        string payload = JsonSerializer.Serialize(snapshot, Json);
        Bundle doomed = await LoadAsync(kind, item.Id, tracked: true, ct);
        db.RemoveRange(doomed.CheckIns);
        db.RemoveRange(doomed.SelfRatings);
        db.RemoveRange(doomed.ManagerRatings);
        db.RemoveRange(doomed.Goals);
        db.RemoveRange(doomed.Reviews);
        db.RemoveRange(doomed.Ratings);
        db.RemoveRange(doomed.Feedback);
        db.RemoveRange(doomed.Idps);
        db.RemoveRange(doomed.Pay);
        db.RemoveRange(doomed.Pips);

        string name = (await org.GetUserAsync(item.EmployeeId, ct))?.FullName ?? "Unknown person";
        string label = $"{kindName} · {(string.IsNullOrEmpty(item.Title) ? name : $"{item.Title} — {name}")}";
        var record = new DeletedRecord
        {
            Id = Guid.NewGuid(),
            CycleId = cycleId,
            EmployeeId = item.EmployeeId,
            Kind = kind,
            ItemId = item.Id,
            Label = label.Length > 400 ? label[..400] : label,
            Payload = payload,
            Reason = reason,
            DeletedById = actorId,
            DeletedByName = actorName,
            DeletedAtUtc = DateTime.UtcNow
        };
        db.DeletedRecords.Add(record);
        AddAudit(actorId, "RecordDeleted", record, reason, correlationId);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(record));
    }

    public async Task<ServiceResult<DeletedRecordDto>> RestoreAsync(
        Guid recordId, Guid actorId, IReadOnlyCollection<string> permissions, string correlationId, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status403Forbidden, "Only an Admin can restore records.");
        }

        DeletedRecord? record = await db.DeletedRecords.FirstOrDefaultAsync(x => x.Id == recordId && x.RestoredAtUtc == null, ct);
        if (record is null)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status404NotFound, "That deleted record was not found.");
        }

        if (record.EmployeeId == actorId)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status403Forbidden, "You cannot restore your own record.");
        }

        // The route has no cycle id, so the closed-cycle rule is checked here. Improvement plans carry on.
        Bundle bundle = JsonSerializer.Deserialize<Bundle>(record.Payload, Json)!;
        if (bundle.Pips.Count == 0 && string.Equals((await org.GetCycleAsync(record.CycleId, ct))?.Status, "Closed", StringComparison.OrdinalIgnoreCase))
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status409Conflict, "This cycle is closed. Reopen it first.");
        }
        db.AddRange(bundle.Goals);
        db.AddRange(bundle.Reviews);
        db.AddRange(bundle.SelfRatings);
        db.AddRange(bundle.ManagerRatings);
        db.AddRange(bundle.Ratings);
        db.AddRange(bundle.Feedback);
        db.AddRange(bundle.Idps);
        db.AddRange(bundle.Pay);
        db.AddRange(bundle.Pips);
        db.AddRange(bundle.CheckIns);
        record.RestoredAtUtc = DateTime.UtcNow;
        AddAudit(actorId, "RecordRestored", record, record.Reason, correlationId);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (ex is DbUpdateException or ArgumentException or InvalidOperationException)
        {
            return Fail<DeletedRecordDto>(StatusCodes.Status409Conflict,
                "This cannot be restored because a newer record has taken its place. Delete that one first.");
        }

        return Ok(ToDto(record));
    }

    private async Task<List<Found>> FindAsync(Guid cycleId, string kind, CancellationToken ct) => kind switch
    {
        "goal" => await db.Kras.Where(k => k.GoalPlan!.CycleId == cycleId)
            .Select(k => new Found(k.Id, k.GoalPlan!.EmployeeId, k.Title)).ToListAsync(ct),
        "review" => await db.AppraisalReviews.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, "")).ToListAsync(ct),
        "rating" => await db.CalibrationAdjustments.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, "Rating " + x.Rating)).ToListAsync(ct),
        "feedback" => await db.FeedbackRequests.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, "Feedback")).ToListAsync(ct),
        "idp" => await db.IdpPlans.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, "")).ToListAsync(ct),
        "pay" => await db.CompensationRecommendations.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, "Increment " + x.IncrementPercent + "%")).ToListAsync(ct),
        _ => await db.PipPlans.Where(x => x.CycleId == cycleId)
            .Select(x => new Found(x.Id, x.EmployeeId, x.Goal)).ToListAsync(ct)
    };

    private async Task<Bundle> LoadAsync(string kind, Guid id, bool tracked, CancellationToken ct)
    {
        IQueryable<T> Read<T>(IQueryable<T> query) where T : class => tracked ? query : query.AsNoTracking();
        var bundle = new Bundle();
        switch (kind)
        {
            case "goal":
                bundle.Goals = await Read(db.Kras.Include(x => x.Kpis).Where(x => x.Id == id)).ToListAsync(ct);
                bundle.SelfRatings = await Read(db.GoalSelfRatings.Include(x => x.KpiActuals).Where(x => x.KraId == id)).ToListAsync(ct);
                bundle.ManagerRatings = await Read(db.ManagerKraRatings.Where(x => x.KraId == id)).ToListAsync(ct);
                break;
            case "review":
                bundle.Reviews = await Read(db.AppraisalReviews
                    .Include(x => x.GoalSelfRatings).ThenInclude(x => x.KpiActuals)
                    .Include(x => x.ManagerKraRatings)
                    .Include(x => x.CompetencyRatings)
                    .Include(x => x.L2PrivateNotes)
                    .Where(x => x.Id == id)).ToListAsync(ct);
                break;
            case "rating":
                bundle.Ratings = await Read(db.CalibrationAdjustments.Where(x => x.Id == id)).ToListAsync(ct);
                break;
            case "feedback":
                bundle.Feedback = await Read(db.FeedbackRequests.Where(x => x.Id == id)).ToListAsync(ct);
                break;
            case "idp":
                bundle.Idps = await Read(db.IdpPlans.Where(x => x.Id == id)).ToListAsync(ct);
                break;
            case "pay":
                bundle.Pay = await Read(db.CompensationRecommendations.Where(x => x.Id == id)).ToListAsync(ct);
                break;
            default:
                // The plan's audit trail is append-only and stays where it is.
                bundle.Pips = await Read(db.PipPlans.Include(x => x.Milestones).Where(x => x.Id == id)).ToListAsync(ct);
                bundle.CheckIns = await Read(db.PipCheckIns.Where(x => x.PipPlanId == id)).ToListAsync(ct);
                break;
        }

        return bundle;
    }

    private void AddAudit(Guid actorId, string action, DeletedRecord record, string reason, string correlationId) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = AppRoles.Admin,
            Action = action,
            EntityType = record.Kind,
            EntityId = record.ItemId,
            CycleId = record.CycleId,
            EmployeeId = record.EmployeeId,
            Reason = reason,
            CorrelationId = correlationId
        });

    private static DeletedRecordDto ToDto(DeletedRecord x) =>
        new(x.Id, x.Label, x.DeletedByName, x.Reason, x.DeletedAtUtc);

    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);

    private static ServiceResult<T> Fail<T>(int status, string message) => new(false, status, Error: message);
}
