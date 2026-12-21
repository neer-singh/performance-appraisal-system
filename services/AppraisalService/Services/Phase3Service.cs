using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

public sealed class Phase3Service(
    AppraisalDbContext db,
    IOrgClient org,
    IConfiguration configuration,
    IPublishEndpoint? publishEndpoint = null)
{

    public async Task<ServiceResult<Guid>> CreateCalibrationSessionAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> permissions, CreateCalibrationSessionRequest request,
        CancellationToken ct)
    {
        if (!Perm.Has(permissions, "calibration.manage"))
        {
            return Forbidden<Guid>("You do not have permission to create calibration sessions.");
        }

        if (!await ValidCycle(cycleId, ct))
        {
            return NotFound<Guid>("Cycle not found.");
        }

        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 160)
        {
            return Bad<Guid>("Session name is required and must be at most 160 characters.");
        }

        var session = new CalibrationSession { Id = Guid.NewGuid(), CycleId = cycleId, Name = request.Name.Trim(), CreatedById = actorId };
        db.CalibrationSessions.Add(session);
        AddAudit(actorId, permissions, "CalibrationSessionCreated", nameof(CalibrationSession), session.Id, cycleId, Guid.Empty,
            null, null, request.Name);
        await db.SaveChangesAsync(ct);
        return Ok(session.Id);
    }

    public async Task<ServiceResult<List<CalibrationSessionDto>>> GetCalibrationSessionsAsync(
        Guid cycleId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "calibration.read"))
        {
            return Forbidden<List<CalibrationSessionDto>>("You do not have permission to view calibration.");
        }

        if (!await ValidCycle(cycleId, ct))
        {
            return NotFound<List<CalibrationSessionDto>>("Cycle not found.");
        }

        List<CalibrationSessionDto> sessions = await db.CalibrationSessions
            .Where(x => x.CycleId == cycleId)
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new CalibrationSessionDto(x.Id, x.Name, x.CreatedAtUtc))
            .ToListAsync(ct);
        return Ok(sessions);
    }

    private static readonly string[] OverallRatings =
        ["Unsatisfactory", "Needs Improvement", "Meets Expectations", "Exceeds Expectations", "Outstanding"];

    public async Task<ServiceResult<CalibrationAdjustmentDto>> AdjustCalibrationAsync(
        Guid cycleId, Guid sessionId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions,
        string correlationId, CalibrationAdjustmentRequest request, CancellationToken ct)
    {
        if (request.Rating is < 1 or > 5 ||
            string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 1000)
        {
            return Bad<CalibrationAdjustmentDto>("Choose a calibrated rating from 1 to 5 and give a reason.");
        }

        if (actorId == employeeId)
        {
            return Forbidden<CalibrationAdjustmentDto>("You cannot calibrate your own rating.");
        }

        if (!Perm.Has(permissions, "calibration.manage"))
        {
            ServiceResult<CalibrationAdjustmentDto>? auth = await CheckManager<CalibrationAdjustmentDto>(actorId, employeeId, cycleId, permissions, "calibration.read", ct);
            if (auth is not null)
            {
                return auth;
            }
        }
        if (!await ValidCycleAndEmployee(cycleId, employeeId, ct))
        {
            return NotFound<CalibrationAdjustmentDto>("Cycle or employee not found.");
        }

        CalibrationSession? session = await db.CalibrationSessions.FirstOrDefaultAsync(x => x.Id == sessionId && x.CycleId == cycleId, ct);
        if (session is null)
        {
            return NotFound<CalibrationAdjustmentDto>("Calibration session not found.");
        }

        CalibrationAdjustment? previous = await db.CalibrationAdjustments.Where(x => x.SessionId == sessionId && x.EmployeeId == employeeId)
            .OrderByDescending(x => x.CreatedAtUtc).FirstOrDefaultAsync(ct);
        var adjustment = new CalibrationAdjustment
        {
            Id = Guid.NewGuid(),
            SessionId = sessionId,
            CycleId = cycleId,
            EmployeeId = employeeId,
            Rating = request.Rating,
            Reason = request.Reason.Trim(),
            AdjustedById = actorId
        };
        // The calibrated rating is the final one, so it replaces the manager's overall rating.
        AppraisalReview? review = await db.AppraisalReviews.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (review?.Status == AppraisalReviewStatus.Calibrated)
        {
            return new ServiceResult<CalibrationAdjustmentDto>(false, StatusCodes.Status409Conflict,
                Error: "This review is already finalized, so its rating can no longer change.");
        }
        review?.OverallRating = OverallRatings[request.Rating - 1];
        db.CalibrationAdjustments.Add(adjustment);
        db.CalibrationAuditEntries.Add(new CalibrationAuditEntry
        {
            Id = Guid.NewGuid(),
            SessionId = sessionId,
            CycleId = cycleId,
            EmployeeId = employeeId,
            ActorId = actorId,
            Action = "CalibrationOverride",
            BeforeJson = JsonSerializer.Serialize(previous is null ? null : new { previous.Rating }),
            AfterJson = JsonSerializer.Serialize(new { adjustment.Rating }),
            Reason = adjustment.Reason
        });
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = Perm.Label(permissions),
            Action = "CalibrationOverride",
            EntityType = nameof(CalibrationAdjustment),
            EntityId = adjustment.Id,
            CycleId = cycleId,
            EmployeeId = employeeId,
            Reason = adjustment.Reason,
            CorrelationId = correlationId,
            BeforeJson = JsonSerializer.Serialize(previous is null ? null : new { previous.Rating }),
            AfterJson = JsonSerializer.Serialize(new { adjustment.Rating })
        });
        await db.SaveChangesAsync(ct);
        return Ok(new CalibrationAdjustmentDto(employeeId, adjustment.Rating,
            adjustment.Reason, adjustment.CreatedAtUtc));
    }

    public async Task<ServiceResult<List<CalibrationAdjustmentDto>>> GetCalibrationAsync(
        Guid cycleId, Guid sessionId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "calibration.read"))
        {
            return Forbidden<List<CalibrationAdjustmentDto>>("You do not have permission to view calibration.");
        }

        if (!Perm.Has(permissions, "people.read.all"))
        {
            List<OrgUserDto> team = await org.GetReportingTreeAsync(actorId, cycleId, false, ct);
            var ids = team.Select(x => x.Id).ToHashSet();
            List<CalibrationAdjustment> rows = await db.CalibrationAdjustments.Where(x => x.CycleId == cycleId && x.SessionId == sessionId && ids.Contains(x.EmployeeId))
                .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
            return Ok(rows.Select(ToDto).ToList());
        }
        List<CalibrationAdjustment> all = await db.CalibrationAdjustments.Where(x => x.CycleId == cycleId && x.SessionId == sessionId)
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        return Ok(all.Select(ToDto).ToList());
    }

    public async Task<ServiceResult<List<CalibrationAuditDto>>> GetCalibrationAuditAsync(
        Guid cycleId, Guid sessionId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!Perm.Has(permissions, "people.read.all"))
        {
            ServiceResult<List<CalibrationAuditDto>>? auth = await CheckManager<List<CalibrationAuditDto>>(actorId, employeeId, cycleId, permissions, "calibration.read", ct);
            if (auth is not null)
            {
                return auth;
            }
        }
        List<CalibrationAuditEntry> rows = await db.CalibrationAuditEntries.Where(x =>
                x.CycleId == cycleId && x.SessionId == sessionId && x.EmployeeId == employeeId)
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        return Ok(rows.Select(x => new CalibrationAuditDto(x.Action, x.BeforeJson, x.AfterJson,
            x.Reason, x.ActorId, x.CreatedAtUtc)).ToList());
    }

    public async Task<ServiceResult<CompensationRecommendationDto>> RecommendCompensationAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions,
        CompensationRecommendationRequest request, CancellationToken ct)
    {
        ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, employeeId, cycleId, permissions, "compensation.recommend", ct);
        if (auth is not null)
        {
            return auth;
        }

        if (request.IncrementPercent < 0 || request.IncrementPercent > 999.99m ||
            decimal.Round(request.IncrementPercent, 2) != request.IncrementPercent ||
            string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 1000 ||
            (request.NewJobTitle?.Trim().Length ?? 0) > 200)
        {
            return Bad<CompensationRecommendationDto>("Increment must be 0 or more (up to two decimal places), and a reason is required.");
        }

        CanManageDto relationship = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        if (!Perm.Has(permissions, "compensation.recommend"))
        {
            return Forbidden<CompensationRecommendationDto>("You do not have permission to recommend compensation.");
        }

        if (!Perm.Has(permissions, "people.read.all") &&
            !string.Equals(relationship.Relationship, "L1", StringComparison.OrdinalIgnoreCase))
        {
            return Forbidden<CompensationRecommendationDto>("The employee's manager must make the recommendation.");
        }

        bool calibrated = await db.AppraisalReviews.AnyAsync(
            x => x.CycleId == cycleId && x.EmployeeId == employeeId && x.Status == AppraisalReviewStatus.Calibrated, ct);
        if (!calibrated)
        {
            return Conflict<CompensationRecommendationDto>("A calibrated appraisal is required before compensation recommendations.");
        }

        // A rejected recommendation can be made again; any other one blocks a second.
        CompensationRecommendation? item = await db.CompensationRecommendations
            .FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (item is not null && item.Status != CompensationStatus.Rejected)
        {
            return Conflict<CompensationRecommendationDto>("A recommendation already exists for this employee and cycle.");
        }

        if (item is null)
        {
            item = new CompensationRecommendation { Id = Guid.NewGuid(), CycleId = cycleId, EmployeeId = employeeId };
            db.CompensationRecommendations.Add(item);
        }
        else
        {
            item.Status = CompensationStatus.PendingManager;
            item.ManagerApproverId = item.AdminApproverId = null;
            item.UpdatedAtUtc = DateTime.UtcNow;
            item.Version++;
        }

        item.RecommendedById = actorId;
        item.IncrementPercent = request.IncrementPercent;
        item.PromotionRecommended = request.PromotionRecommended;
        item.NewJobTitle = request.PromotionRecommended && !string.IsNullOrWhiteSpace(request.NewJobTitle)
            ? request.NewJobTitle.Trim()
            : null;
        item.Reason = request.Reason.Trim();
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? employee = await org.GetUserAsync(employeeId, ct);
        if (employee?.L2ManagerId is Guid l2Id)
        {
            OrgUserDto? l2 = await org.GetUserAsync(l2Id, ct);
            await NotificationHelper.SendAsync(
                publishEndpoint,
                l2?.Email,
                l2?.FullName,
                "CompensationRecommended",
                $"[Compensation] Senior manager approval needed for {employee.FullName}",
                "Compensation Recommendation Submitted",
                $"The manager recommended an increment percentage for {employee.FullName}. Please review it in Compensation & Promotions.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict<CompensationRecommendationDto>("A recommendation was concurrently created."); }

        return Ok(ToDto(item));
    }

    public async Task<ServiceResult<CompensationRecommendationDto>> DecideCompensationAsync(
        Guid cycleId, Guid recommendationId, Guid actorId, IReadOnlyCollection<string> permissions,
        string stage, CompensationDecisionRequest request, CancellationToken ct)
    {
        CompensationRecommendation? item = await db.CompensationRecommendations.FirstOrDefaultAsync(x => x.Id == recommendationId && x.CycleId == cycleId, ct);
        if (item is null)
        {
            return NotFound<CompensationRecommendationDto>("Recommendation not found.");
        }

        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 1000 ||
            (request.Decision != "Approve" && request.Decision != "Reject"))
        {
            return Bad<CompensationRecommendationDto>("Decision must be Approve or Reject and include a reason.");
        }

        if (actorId == item.EmployeeId)
        {
            return Forbidden<CompensationRecommendationDto>("You cannot decide your own compensation.");
        }

        if (stage == "manager")
        {
            bool adminActor = Perm.Has(permissions, "compensation.finalize");
            if (!Perm.Has(permissions, "compensation.approve"))
            {
                return Forbidden<CompensationRecommendationDto>("You do not have permission to approve compensation.");
            }

            if (!adminActor && actorId == item.RecommendedById)
            {
                return Forbidden<CompensationRecommendationDto>("A separate manager must approve.");
            }

            ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, item.EmployeeId, cycleId, permissions, "compensation.approve", ct);
            if (auth is not null)
            {
                return auth;
            }

            CanManageDto relationship = await org.CanManageAsync(actorId, item.EmployeeId, cycleId, ct);
            if (!adminActor && !string.Equals(relationship.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            {
                return Forbidden<CompensationRecommendationDto>("The assigned senior manager must review the recommendation.");
            }

            if (item.Status != CompensationStatus.PendingManager)
            {
                return Conflict<CompensationRecommendationDto>("Manager stage already decided.");
            }

            item.ManagerApproverId = actorId;
            item.Status = request.Decision == "Approve" ? CompensationStatus.PendingAdmin : CompensationStatus.Rejected;
        }
        else
        {
            if (!Perm.Has(permissions, "compensation.finalize"))
            {
                return Forbidden<CompensationRecommendationDto>("You do not have permission to approve the final stage.");
            }

            if (item.Status != CompensationStatus.PendingAdmin)
            {
                return Conflict<CompensationRecommendationDto>("Manager approval is required first.");
            }

            item.AdminApproverId = actorId;
            item.Status = request.Decision == "Approve" ? CompensationStatus.Approved : CompensationStatus.Rejected;
        }
        item.Version++;
        item.UpdatedAtUtc = DateTime.UtcNow;
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = stage == "admin" ? AppRoles.Admin : AppRoles.Manager,
            Action = $"Compensation{stage}Decision",
            EntityType = nameof(CompensationRecommendation),
            EntityId = item.Id,
            CycleId = cycleId,
            EmployeeId = item.EmployeeId,
            Reason = request.Reason.Trim(),
            BeforeJson = JsonSerializer.Serialize(new { Status = stage == "admin" ? CompensationStatus.PendingAdmin : CompensationStatus.PendingManager }),
            AfterJson = JsonSerializer.Serialize(new { item.Status, request.Decision })
        });
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? employee = await org.GetUserAsync(item.EmployeeId, ct);
        if (item.Status == CompensationStatus.PendingAdmin)
        {
            await NotificationHelper.NotifyAdminsAsync(
                publishEndpoint,
                org,
                actorId,
                cycleId,
                "CompensationPendingAdmin",
                $"[Compensation] Final Admin approval needed for {employee?.FullName}",
                "Increment approved by senior manager",
                $"The senior manager approved the increment for {employee?.FullName}. It is ready for final Admin approval.",
                Guid.NewGuid(),
                ct);
        }
        else if (item.Status == CompensationStatus.Approved)
        {
            await NotificationHelper.SendAsync(
                publishEndpoint,
                employee?.Email,
                employee?.FullName,
                "CompensationApproved",
                "[Compensation] Your cycle merit & promotion review is finalized",
                "Compensation Review Finalized",
                "Your increment percentage and promotion decision for this cycle are final.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Conflict<CompensationRecommendationDto>("Recommendation was concurrently changed."); }

        return Ok(ToDto(item));
    }

    public async Task<ServiceResult<List<CompensationRecommendationDto>>> GetCycleCompensationAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (!await ValidCycle(cycleId, ct))
        {
            return NotFound<List<CompensationRecommendationDto>>("Cycle not found.");
        }

        IQueryable<CompensationRecommendation> query = db.CompensationRecommendations.Where(x => x.CycleId == cycleId);
        if (Perm.Has(permissions, "people.read.all"))
        {
            List<CompensationRecommendation> all = await query.OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
            return Ok(all.Select(ToDto).ToList());
        }

        if (Perm.Has(permissions, "compensation.read"))
        {
            List<OrgUserDto> tree = await org.GetReportingTreeAsync(actorId, cycleId, false, ct);
            var allowedIds = tree.Select(u => u.Id).Append(actorId).ToHashSet();
            List<CompensationRecommendation> scoped = await query.Where(x => allowedIds.Contains(x.EmployeeId)).OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
            return Ok(scoped.Select(ToDto).ToList());
        }

        if (!Perm.IsParticipant(permissions))
        {
            return Forbidden<List<CompensationRecommendationDto>>("Access denied.");
        }

        List<CompensationRecommendation> own = await query
            .Where(x => x.EmployeeId == actorId && x.Status == CompensationStatus.Approved)
            .OrderBy(x => x.CreatedAtUtc)
            .ToListAsync(ct);
        return Ok(own.Select(ToDto).ToList());
    }

    public async Task<ServiceResult<CompensationRecommendationDto>> GetCompensationAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        // Your own record, whatever your role: only once it is approved.
        bool employeeOnlyView = actorId == employeeId;
        if (employeeOnlyView && !Perm.IsParticipant(permissions))
        {
            return Forbidden<CompensationRecommendationDto>("Access denied.");
        }

        if (!employeeOnlyView && !Perm.Has(permissions, "people.read.all"))
        {
            ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, employeeId, cycleId, permissions, "compensation.read", ct);
            if (auth is not null)
            {
                return auth;
            }
        }

        CompensationRecommendation? item = await db.CompensationRecommendations.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (item is null || (employeeOnlyView && item.Status != CompensationStatus.Approved))
        {
            return NotFound<CompensationRecommendationDto>("Recommendation not found.");
        }

        return Ok(ToDto(item));
    }

    private async Task<bool> ValidCycle(Guid cycleId, CancellationToken ct) => await org.GetCycleAsync(cycleId, ct) is not null;
    private async Task<bool> ValidCycleAndEmployee(Guid cycleId, Guid employeeId, CancellationToken ct) =>
        await ValidCycle(cycleId, ct) && await org.GetUserAsync(employeeId, ct) is not null;
    private async Task<ServiceResult<T>?> CheckManager<T>(Guid actorId, Guid employeeId, Guid cycleId,
        IReadOnlyCollection<string> permissions, string key, CancellationToken ct)
    {
        if (Perm.Has(permissions, "people.read.all"))
        {
            return actorId == employeeId ? Forbidden<T>("Self-approval is not permitted.") : null;
        }

        if (!Perm.Has(permissions, key))
        {
            return Forbidden<T>("You do not have permission for this action.");
        }

        if (actorId == employeeId)
        {
            return Forbidden<T>("Self-approval is not permitted.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage ? null : Forbidden<T>("Employee is outside your reporting hierarchy.");
    }
    private void AddAudit(Guid actorId, IReadOnlyCollection<string> permissions, string action, string entityType,
        Guid entityId, Guid cycleId, Guid employeeId, string? beforeJson, string? afterJson, string? reason) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = Perm.Label(permissions),
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            CycleId = cycleId,
            EmployeeId = employeeId,
            BeforeJson = beforeJson,
            AfterJson = afterJson,
            Reason = reason,
            CorrelationId = Guid.NewGuid().ToString(),
            CreatedAtUtc = DateTime.UtcNow
        });

    private static CalibrationAdjustmentDto ToDto(CalibrationAdjustment x) =>
        new(x.EmployeeId, x.Rating, x.Reason, x.CreatedAtUtc);
    private static CompensationRecommendationDto ToDto(CompensationRecommendation x) =>
        new(x.Id, x.CycleId, x.EmployeeId, x.IncrementPercent, x.PromotionRecommended, x.Reason,
            x.Status.ToString(), x.RecommendedById, x.ManagerApproverId, x.AdminApproverId, x.CreatedAtUtc, x.NewJobTitle);

    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Bad<T>(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);
    private static ServiceResult<T> Forbidden<T>(string message) => new(false, StatusCodes.Status403Forbidden, Error: message);
    private static ServiceResult<T> Conflict<T>(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
    private static ServiceResult<T> NotFound<T>(string message) => new(false, StatusCodes.Status404NotFound, Error: message);
}
