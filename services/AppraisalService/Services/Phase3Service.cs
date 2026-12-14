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
    private readonly decimal _incrementCap = configuration.GetValue("Compensation:MaxIncrementPercent", 11m);

    public async Task<ServiceResult<Guid>> CreateCalibrationSessionAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> roles, CreateCalibrationSessionRequest request,
        CancellationToken ct)
    {
        if (!HasRole(roles, AppRoles.Admin))
        {
            return Forbidden<Guid>("Only HR/Admin can create calibration sessions.");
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
        AddAudit(actorId, roles, "CalibrationSessionCreated", nameof(CalibrationSession), session.Id, cycleId, Guid.Empty,
            null, null, request.Name);
        await db.SaveChangesAsync(ct);
        return Ok(session.Id);
    }

    public async Task<ServiceResult<List<CalibrationSessionDto>>> GetCalibrationSessionsAsync(
        Guid cycleId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (!HasRole(roles, AppRoles.Admin) && !HasRole(roles, AppRoles.Manager))
        {
            return Forbidden<List<CalibrationSessionDto>>("Manager or HR/Admin role required.");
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

    public async Task<ServiceResult<CalibrationAdjustmentDto>> AdjustCalibrationAsync(
        Guid cycleId, Guid sessionId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles,
        string correlationId, CalibrationAdjustmentRequest request, CancellationToken ct)
    {
        if (request.Performance is < 1 or > 3 || request.Potential is < 1 or > 3 ||
            string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 1000)
        {
            return Bad<CalibrationAdjustmentDto>("Performance and potential must each be 1-3; reason is required.");
        }

        if (actorId == employeeId)
        {
            return Forbidden<CalibrationAdjustmentDto>("You cannot calibrate your own rating.");
        }

        if (!HasRole(roles, AppRoles.Admin))
        {
            ServiceResult<CalibrationAdjustmentDto>? auth = await CheckManager<CalibrationAdjustmentDto>(actorId, employeeId, cycleId, roles, ct);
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
            Performance = request.Performance,
            Potential = request.Potential,
            Reason = request.Reason.Trim(),
            AdjustedById = actorId
        };
        db.CalibrationAdjustments.Add(adjustment);
        db.CalibrationAuditEntries.Add(new CalibrationAuditEntry
        {
            Id = Guid.NewGuid(),
            SessionId = sessionId,
            CycleId = cycleId,
            EmployeeId = employeeId,
            ActorId = actorId,
            Action = "CalibrationOverride",
            BeforeJson = JsonSerializer.Serialize(previous is null ? null : new { previous.Performance, previous.Potential }),
            AfterJson = JsonSerializer.Serialize(new { adjustment.Performance, adjustment.Potential }),
            Reason = adjustment.Reason
        });
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = HasRole(roles, AppRoles.Admin) ? AppRoles.Admin : AppRoles.Manager,
            Action = "CalibrationOverride",
            EntityType = nameof(CalibrationAdjustment),
            EntityId = adjustment.Id,
            CycleId = cycleId,
            EmployeeId = employeeId,
            Reason = adjustment.Reason,
            CorrelationId = correlationId,
            BeforeJson = JsonSerializer.Serialize(previous is null ? null : new { previous.Performance, previous.Potential }),
            AfterJson = JsonSerializer.Serialize(new { adjustment.Performance, adjustment.Potential })
        });
        await db.SaveChangesAsync(ct);
        return Ok(new CalibrationAdjustmentDto(employeeId, adjustment.Performance, adjustment.Potential,
            adjustment.Reason, adjustment.CreatedAtUtc));
    }

    public async Task<ServiceResult<List<CalibrationAdjustmentDto>>> GetCalibrationAsync(
        Guid cycleId, Guid sessionId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (!HasRole(roles, AppRoles.Admin) && !HasRole(roles, AppRoles.Manager))
        {
            return Forbidden<List<CalibrationAdjustmentDto>>("Manager or HR/Admin role required.");
        }

        if (!HasRole(roles, AppRoles.Admin))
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
        Guid cycleId, Guid sessionId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (!HasRole(roles, AppRoles.Admin))
        {
            ServiceResult<List<CalibrationAuditDto>>? auth = await CheckManager<List<CalibrationAuditDto>>(actorId, employeeId, cycleId, roles, ct);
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
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles,
        CompensationRecommendationRequest request, CancellationToken ct)
    {
        ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, employeeId, cycleId, roles, ct);
        if (auth is not null)
        {
            return auth;
        }

        if (request.IncrementPercent < 0 || request.IncrementPercent > _incrementCap ||
            decimal.Round(request.IncrementPercent, 2) != request.IncrementPercent ||
            string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 1000)
        {
            return Bad<CompensationRecommendationDto>($"Increment must be between 0 and {_incrementCap}% with at most two decimal places, and reason is required.");
        }

        CanManageDto relationship = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        if (!HasRole(roles, AppRoles.Admin) &&
            !string.Equals(relationship.Relationship, "L1", StringComparison.OrdinalIgnoreCase))
        {
            return Forbidden<CompensationRecommendationDto>("The employee's assigned L1 manager must make the recommendation.");
        }

        bool calibrated = await db.AppraisalReviews.AnyAsync(
            x => x.CycleId == cycleId && x.EmployeeId == employeeId && x.Status == AppraisalReviewStatus.Calibrated, ct);
        if (!calibrated)
        {
            return Conflict<CompensationRecommendationDto>("A calibrated appraisal is required before compensation recommendations.");
        }

        if (await db.CompensationRecommendations.AnyAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct))
        {
            return Conflict<CompensationRecommendationDto>("A recommendation already exists for this employee and cycle.");
        }

        var item = new CompensationRecommendation
        {
            Id = Guid.NewGuid(),
            CycleId = cycleId,
            EmployeeId = employeeId,
            RecommendedById = actorId,
            IncrementPercent = request.IncrementPercent,
            PromotionRecommended = request.PromotionRecommended,
            Reason = request.Reason.Trim()
        };
        db.CompensationRecommendations.Add(item);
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
                $"[Compensation] L2 approval needed for {employee.FullName}",
                "Compensation Recommendation Submitted",
                $"L1 Manager submitted a percentage-based merit recommendation for {employee.FullName}. Please review inside Compensation & Promos.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict<CompensationRecommendationDto>("A recommendation was concurrently created."); }

        return Ok(ToDto(item));
    }

    public async Task<ServiceResult<CompensationRecommendationDto>> DecideCompensationAsync(
        Guid cycleId, Guid recommendationId, Guid actorId, IReadOnlyCollection<string> roles,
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
            bool adminActor = HasRole(roles, AppRoles.Admin);
            if (!adminActor && !HasRole(roles, AppRoles.Manager))
            {
                return Forbidden<CompensationRecommendationDto>("Manager role required.");
            }

            if (!adminActor && actorId == item.RecommendedById)
            {
                return Forbidden<CompensationRecommendationDto>("A separate manager must approve.");
            }

            ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, item.EmployeeId, cycleId, roles, ct);
            if (auth is not null)
            {
                return auth;
            }

            CanManageDto relationship = await org.CanManageAsync(actorId, item.EmployeeId, cycleId, ct);
            if (!adminActor && !string.Equals(relationship.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            {
                return Forbidden<CompensationRecommendationDto>("The assigned L2 manager must review the recommendation.");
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
            if (!HasRole(roles, AppRoles.Admin))
            {
                return Forbidden<CompensationRecommendationDto>("Only HR/Admin can approve the final stage.");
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
                $"[Compensation] Final HR sign-off required for {employee?.FullName}",
                "Compensation Passed L2 Manager Review",
                $"L2 Manager approved the percentage recommendation for {employee?.FullName}. Ready for final HR/Admin approval.",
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
                "HR and Leadership have finalized your cycle merit increment percentage and promotion decision.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Conflict<CompensationRecommendationDto>("Recommendation was concurrently changed."); }

        return Ok(ToDto(item));
    }

    public async Task<ServiceResult<List<CompensationRecommendationDto>>> GetCycleCompensationAsync(
        Guid cycleId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (!await ValidCycle(cycleId, ct))
        {
            return NotFound<List<CompensationRecommendationDto>>("Cycle not found.");
        }

        IQueryable<CompensationRecommendation> query = db.CompensationRecommendations.Where(x => x.CycleId == cycleId);
        if (HasRole(roles, AppRoles.Admin))
        {
            List<CompensationRecommendation> all = await query.OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
            return Ok(all.Select(ToDto).ToList());
        }

        if (HasRole(roles, AppRoles.Manager))
        {
            List<OrgUserDto> tree = await org.GetReportingTreeAsync(actorId, cycleId, false, ct);
            var allowedIds = tree.Select(u => u.Id).Append(actorId).ToHashSet();
            List<CompensationRecommendation> scoped = await query.Where(x => allowedIds.Contains(x.EmployeeId)).OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
            return Ok(scoped.Select(ToDto).ToList());
        }

        if (!HasRole(roles, AppRoles.Employee))
        {
            return Forbidden<List<CompensationRecommendationDto>>("Authorized role required.");
        }

        List<CompensationRecommendation> own = await query
            .Where(x => x.EmployeeId == actorId && x.Status == CompensationStatus.Approved)
            .OrderBy(x => x.CreatedAtUtc)
            .ToListAsync(ct);
        return Ok(own.Select(ToDto).ToList());
    }

    public async Task<ServiceResult<CompensationRecommendationDto>> GetCompensationAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        bool employeeOnlyView = false;
        if (!HasRole(roles, AppRoles.Admin))
        {
            if (actorId == employeeId)
            {
                if (!HasRole(roles, AppRoles.Employee))
                {
                    return Forbidden<CompensationRecommendationDto>("Employee role required.");
                }

                employeeOnlyView = true;
            }
            else
            {
                ServiceResult<CompensationRecommendationDto>? auth = await CheckManager<CompensationRecommendationDto>(actorId, employeeId, cycleId, roles, ct);
                if (auth is not null)
                {
                    return auth;
                }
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
        IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (HasRole(roles, AppRoles.Admin))
        {
            return actorId == employeeId ? Forbidden<T>("Self-approval is not permitted.") : null;
        }

        if (!HasRole(roles, AppRoles.Manager))
        {
            return Forbidden<T>("Manager role required.");
        }

        if (actorId == employeeId)
        {
            return Forbidden<T>("Self-approval is not permitted.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage ? null : Forbidden<T>("Employee is outside your reporting hierarchy.");
    }
    private static bool HasRole(IReadOnlyCollection<string> roles, string role) =>
        roles.Contains(role, StringComparer.OrdinalIgnoreCase);
    private void AddAudit(Guid actorId, IReadOnlyCollection<string> roles, string action, string entityType,
        Guid entityId, Guid cycleId, Guid employeeId, string? beforeJson, string? afterJson, string? reason) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = HasRole(roles, AppRoles.Admin) ? AppRoles.Admin : roles.FirstOrDefault() ?? string.Empty,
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
        new(x.EmployeeId, x.Performance, x.Potential, x.Reason, x.CreatedAtUtc);
    private static CompensationRecommendationDto ToDto(CompensationRecommendation x) =>
        new(x.Id, x.CycleId, x.EmployeeId, x.IncrementPercent, x.PromotionRecommended, x.Reason,
            x.Status.ToString(), x.RecommendedById, x.ManagerApproverId, x.AdminApproverId, x.CreatedAtUtc);

    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Bad<T>(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);
    private static ServiceResult<T> Forbidden<T>(string message) => new(false, StatusCodes.Status403Forbidden, Error: message);
    private static ServiceResult<T> Conflict<T>(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
    private static ServiceResult<T> NotFound<T>(string message) => new(false, StatusCodes.Status404NotFound, Error: message);
}
