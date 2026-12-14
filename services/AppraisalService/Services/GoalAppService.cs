using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Events;
using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

public record ServiceResult<T>(bool Success, int StatusCode, T? Data = default, string? Error = null, IReadOnlyList<string>? Errors = null);

public sealed class GoalAppService(
    AppraisalDbContext db,
    IOrgClient orgClient,
    IPublishEndpoint publishEndpoint,
    ILogger<GoalAppService> logger)
{
    public async Task<ServiceResult<GoalPlanDto>> GetGoalPlanAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid actorId,
        IReadOnlyCollection<string> actorRoles,
        CancellationToken ct = default)
    {
        bool isAdmin = actorRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
        bool isManager = actorRoles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase);
        if (targetEmployeeId != actorId && !isAdmin)
        {
            if (!isManager)
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                    Error: "Employees cannot view manager or peer goal plans.");
            }

            CanManageDto canManage = await orgClient.CanManageAsync(actorId, targetEmployeeId, cycleId, ct);
            if (!canManage.CanManage)
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                    Error: "You are not authorized to view another manager's or unrelated team's goals.");
            }
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        if (plan is null)
        {
            return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, new GoalPlanDto(
                null, cycleId, targetEmployeeId, GoalPlanStatus.Draft.ToString(), 0m,
                null, null, null, null, null, [], []));
        }

        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(plan));
    }

    public async Task<ServiceResult<GoalPlanDto>> SaveDraftAsync(
        Guid cycleId,
        Guid employeeId,
        string actorRole,
        string correlationId,
        SaveGoalPlanRequest request,
        CancellationToken ct = default)
    {
        OrgCycleDto? cycle = await orgClient.GetCycleAsync(cycleId, ct);
        if (cycle is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Appraisal cycle not found.");
        }

        if (!string.Equals(cycle.Status, "Active", StringComparison.OrdinalIgnoreCase))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict, Error: "Goals can only be edited during an Active cycle.");
        }

        if (request.Kras is null || request.Kras.Count == 0 || request.Kras.Count > cycle.MaxKras) // the minimum applies at submit, so drafts can be built up
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: $"A goal plan must contain between 1 and {cycle.MaxKras} KRAs.");
        }

        GoalPlan? plan = await db.GoalPlans
            .Include(p => p.Kras).ThenInclude(k => k.Kpis)
            .Include(p => p.Reviews)
            .FirstOrDefaultAsync(p => p.CycleId == cycleId && p.EmployeeId == employeeId, ct);

        string? beforeJson = null;

        if (plan is null)
        {
            plan = new GoalPlan
            {
                Id = Guid.NewGuid(),
                CycleId = cycleId,
                EmployeeId = employeeId,
                Status = GoalPlanStatus.Draft,
                UpdatedAtUtc = DateTime.UtcNow
            };
            db.GoalPlans.Add(plan);
        }
        else
        {
            if (!GoalStateMachine.CanEmployeeEdit(plan.Status))
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                    Error: $"Goals in '{plan.Status}' state cannot be edited. Ask your manager for changes or HR to unlock.");
            }

            beforeJson = JsonSerializer.Serialize(new { plan.Status, KraCount = plan.Kras.Count });
            foreach (Kra? oldKra in plan.Kras.ToList())
            {
                db.Kpis.RemoveRange(oldKra.Kpis);
            }
            db.Kras.RemoveRange(plan.Kras);
            plan.Kras.Clear();
            plan.UpdatedAtUtc = DateTime.UtcNow;
        }

        int kraOrder = 1;
        foreach (KraInput kraIn in request.Kras)
        {
            var kra = new Kra
            {
                Id = Guid.NewGuid(),
                GoalPlanId = plan.Id,
                Title = kraIn.Title.Trim(),
                Description = kraIn.Description?.Trim() ?? string.Empty,
                Weightage = Math.Round(kraIn.Weightage, 2, MidpointRounding.AwayFromZero),
                SortOrder = kraOrder++
            };

            int kpiOrder = 1;
            foreach (KpiInput kpiIn in kraIn.Kpis)
            {
                var kpi = new Kpi
                {
                    Id = Guid.NewGuid(),
                    KraId = kra.Id,
                    MetricName = kpiIn.MetricName.Trim(),
                    TargetValue = kpiIn.TargetValue.Trim(),
                    Unit = kpiIn.Unit.Trim(),
                    MeasurementMethod = kpiIn.MeasurementMethod?.Trim() ?? string.Empty,
                    SortOrder = kpiOrder++
                };
                kra.Kpis.Add(kpi);
                db.Kpis.Add(kpi);
            }

            plan.Kras.Add(kra);
            db.Kras.Add(kra);
        }

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = employeeId,
            ActorRole = actorRole,
            Action = "GoalsDraftSaved",
            EntityType = nameof(GoalPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = employeeId,
            BeforeJson = beforeJson,
            AfterJson = JsonSerializer.Serialize(new { plan.Status, KraCount = plan.Kras.Count, TotalWeightage = plan.Kras.Sum(k => k.Weightage) }),
            CorrelationId = correlationId
        });

        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    public async Task<ServiceResult<GoalPlanDto>> SubmitAsync(
        Guid cycleId,
        Guid employeeId,
        string actorRole,
        string correlationId,
        CancellationToken ct = default)
    {
        OrgCycleDto? cycle = await orgClient.GetCycleAsync(cycleId, ct);
        if (cycle is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Appraisal cycle not found.");
        }

        if (!string.Equals(cycle.Status, "Active", StringComparison.OrdinalIgnoreCase))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict, Error: "Goals can only be submitted in an Active cycle.");
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        if (plan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: "Please save your KRA goals before submitting.",
                Errors: [$"At least {cycle.MinKras} KRA(s) totaling 100.00% weightage are required."]);
        }

        if (!GoalStateMachine.CanSubmit(plan.Status))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: $"Cannot submit goals from '{plan.Status}' status.");
        }

        IReadOnlyList<string> errors = GoalStateMachine.ValidateForSubmit([.. plan.Kras], cycle.MinKras, cycle.MaxKras);
        if (errors.Count > 0)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: errors[0], Errors: errors);
        }

        GoalPlanStatus prevStatus = plan.Status;
        plan.Status = GoalPlanStatus.Submitted;
        plan.SubmittedAtUtc = DateTime.UtcNow;
        plan.UpdatedAtUtc = DateTime.UtcNow;

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = employeeId,
            ActorRole = actorRole,
            Action = "GoalsSubmitted",
            EntityType = nameof(GoalPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = employeeId,
            BeforeJson = JsonSerializer.Serialize(new { Status = prevStatus.ToString() }),
            AfterJson = JsonSerializer.Serialize(new { Status = plan.Status.ToString(), TotalWeightage = plan.Kras.Sum(k => k.Weightage) }),
            CorrelationId = correlationId
        });

        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? emp = await orgClient.GetUserAsync(employeeId, ct);
        await SafePublishAsync(new GoalSubmittedEvent
        {
            CorrelationId = Guid.TryParse(correlationId, out Guid cid) ? cid : Guid.NewGuid(),
            CycleId = cycleId,
            CycleName = cycle.Name,
            GoalPlanId = plan.Id,
            EmployeeId = employeeId,
            EmployeeName = emp?.FullName ?? "Employee",
            EmployeeEmail = emp?.Email ?? "",
            L1ManagerId = emp?.L1ManagerId,
            L1ManagerName = emp?.L1ManagerName,
            L1ManagerEmail = emp?.L1ManagerEmail,
            KraCount = plan.Kras.Count,
            TotalWeightage = plan.Kras.Sum(k => k.Weightage)
        }, ct);

        await db.SaveChangesAsync(ct);

        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(plan));
    }

    public async Task<ServiceResult<GoalPlanDto>> ReviewAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid reviewerId,
        string reviewerName,
        IReadOnlyCollection<string> reviewerRoles,
        string correlationId,
        ReviewGoalPlanRequest request,
        CancellationToken ct = default)
    {
        bool isAdminRole = reviewerRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
        bool isManagerRole = reviewerRoles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase);

        if (!isManagerRole && !isAdminRole)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                Error: "Only Managers can review goal plans.");
        }

        if (targetEmployeeId == reviewerId)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                Error: "Self-approval is not permitted.");
        }

        CanManageDto canManage = isAdminRole
            ? new CanManageDto(true, "Admin")
            : await orgClient.CanManageAsync(reviewerId, targetEmployeeId, cycleId, ct);
        if (!canManage.CanManage)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                Error: "IDOR guard: target employee is not in your reporting tree for this cycle.");
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        if (plan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Employee goal plan not found.");
        }

        if (!GoalStateMachine.CanManagerReview(plan.Status))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: $"Goal plan must be in 'Submitted' status to review (currently '{plan.Status}').");
        }

        GoalPlanStatus prevStatus = plan.Status;
        if (request.Decision == "Approved")
        {
            plan.Status = GoalPlanStatus.Approved;
            plan.ApprovedAtUtc = DateTime.UtcNow;
            plan.ApprovedBy = reviewerId;
        }
        else
        {
            plan.Status = GoalPlanStatus.ChangesRequested;
        }

        plan.UpdatedAtUtc = DateTime.UtcNow;

        db.KraReviews.Add(new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = plan.Id,
            ReviewerId = reviewerId,
            ReviewerName = string.IsNullOrWhiteSpace(reviewerName) ? canManage.Relationship + " Manager" : reviewerName,
            ReviewerRole = canManage.Relationship,
            Decision = request.Decision,
            Comment = request.Comment?.Trim()
        });

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = reviewerId,
            ActorRole = canManage.Relationship,
            Action = request.Decision == "Approved" ? "GoalsApproved" : "GoalsChangesRequested",
            EntityType = nameof(GoalPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = targetEmployeeId,
            BeforeJson = JsonSerializer.Serialize(new { Status = prevStatus.ToString() }),
            AfterJson = JsonSerializer.Serialize(new { Status = plan.Status.ToString() }),
            Reason = request.Comment?.Trim(),
            CorrelationId = correlationId
        });

        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgCycleDto? cycle = await orgClient.GetCycleAsync(cycleId, ct);
        OrgUserDto? emp = await orgClient.GetUserAsync(targetEmployeeId, ct);
        await SafePublishAsync(new GoalReviewedEvent
        {
            CorrelationId = Guid.TryParse(correlationId, out Guid cid) ? cid : Guid.NewGuid(),
            CycleId = cycleId,
            CycleName = cycle?.Name ?? "",
            GoalPlanId = plan.Id,
            EmployeeId = targetEmployeeId,
            EmployeeName = emp?.FullName ?? "Employee",
            EmployeeEmail = emp?.Email ?? "",
            ReviewerId = reviewerId,
            ReviewerName = string.IsNullOrWhiteSpace(reviewerName) ? "Manager" : reviewerName,
            Decision = request.Decision,
            Comment = request.Comment?.Trim()
        }, ct);

        await db.SaveChangesAsync(ct);

        GoalPlan? refreshed = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(refreshed!));
    }

    public async Task<ServiceResult<GoalPlanDto>> LockAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid hrActorId,
        IReadOnlyCollection<string> actorRoles,
        string correlationId,
        CancellationToken ct = default)
    {
        if (!actorRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden, Error: "Only Admins can lock goal plans.");
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        if (plan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Goal plan not found.");
        }

        if (!GoalStateMachine.CanHrLock(plan.Status))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: $"Only Approved goal plans can be locked (currently '{plan.Status}').");
        }

        plan.Status = GoalPlanStatus.Locked;
        plan.LockedAtUtc = DateTime.UtcNow;
        plan.UpdatedAtUtc = DateTime.UtcNow;

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = hrActorId,
            ActorRole = AppRoles.Admin,
            Action = "GoalsLocked",
            EntityType = nameof(GoalPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = targetEmployeeId,
            BeforeJson = JsonSerializer.Serialize(new { Status = nameof(GoalPlanStatus.Approved) }),
            AfterJson = JsonSerializer.Serialize(new { Status = nameof(GoalPlanStatus.Locked) }),
            CorrelationId = correlationId
        });

        await db.SaveChangesAsync(ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(plan));
    }

    public async Task<ServiceResult<GoalPlanDto>> UnlockAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid hrActorId,
        string hrActorName,
        IReadOnlyCollection<string> actorRoles,
        string correlationId,
        UnlockGoalPlanRequest request,
        CancellationToken ct = default)
    {
        if (!actorRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden, Error: "Only Admins can unlock goals.");
        }

        if (targetEmployeeId == hrActorId)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden, Error: "You cannot unlock your own goals.");
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        if (plan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Goal plan not found.");
        }

        if (!GoalStateMachine.CanHrUnlock(plan.Status))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: $"Only Approved or Locked goal plans can be unlocked (currently '{plan.Status}').");
        }

        GoalPlanStatus prevStatus = plan.Status;
        plan.Status = GoalPlanStatus.ChangesRequested;
        plan.LockedAtUtc = null;
        plan.UpdatedAtUtc = DateTime.UtcNow;

        db.KraReviews.Add(new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = plan.Id,
            ReviewerId = hrActorId,
            ReviewerName = string.IsNullOrWhiteSpace(hrActorName) ? "System Admin" : hrActorName,
            ReviewerRole = AppRoles.Admin,
            Decision = "Unlocked",
            Comment = request.Reason.Trim()
        });

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = hrActorId,
            ActorRole = AppRoles.Admin,
            Action = "GoalsUnlockedByAdmin",
            EntityType = nameof(GoalPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = targetEmployeeId,
            BeforeJson = JsonSerializer.Serialize(new { Status = prevStatus.ToString() }),
            AfterJson = JsonSerializer.Serialize(new { Status = plan.Status.ToString() }),
            Reason = request.Reason.Trim(),
            CorrelationId = correlationId
        });

        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgCycleDto? cycle = await orgClient.GetCycleAsync(cycleId, ct);
        OrgUserDto? emp = await orgClient.GetUserAsync(targetEmployeeId, ct);
        await SafePublishAsync(new GoalUnlockedEvent
        {
            CorrelationId = Guid.TryParse(correlationId, out Guid cid) ? cid : Guid.NewGuid(),
            CycleId = cycleId,
            CycleName = cycle?.Name ?? "",
            GoalPlanId = plan.Id,
            EmployeeId = targetEmployeeId,
            EmployeeName = emp?.FullName ?? "Employee",
            EmployeeEmail = emp?.Email ?? "",
            UnlockedByHrId = hrActorId,
            UnlockedByHrName = string.IsNullOrWhiteSpace(hrActorName) ? "HR Admin" : hrActorName,
            Reason = request.Reason.Trim()
        }, ct);

        await db.SaveChangesAsync(ct);

        GoalPlan? refreshed = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(refreshed!));
    }

    public async Task<ServiceResult<List<TeamGoalRowDto>>> GetTeamGoalsAsync(
        Guid cycleId,
        Guid actorId,
        IReadOnlyCollection<string> actorRoles,
        CancellationToken ct = default)
    {
        bool isAdmin = actorRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
        bool isManager = actorRoles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase);

        if (!isAdmin && !isManager)
        {
            return new ServiceResult<List<TeamGoalRowDto>>(false, StatusCodes.Status403Forbidden,
                Error: "Manager or Admin role required.");
        }

        List<OrgUserDto> tree = await orgClient.GetReportingTreeAsync(actorId, cycleId, includeAllForAdmin: isAdmin, ct);
        var empIds = tree.Where(e => e.Id != actorId).Select(e => e.Id).ToList();

        List<GoalPlan> plans = await db.GoalPlans
            .Include(p => p.Kras)
            .Where(p => p.CycleId == cycleId && empIds.Contains(p.EmployeeId))
            .ToListAsync(ct);

        var planMap = plans.ToDictionary(p => p.EmployeeId);

        var rows = tree.Where(e => e.Id != actorId)
            .Select(e =>
            {
                planMap.TryGetValue(e.Id, out GoalPlan? plan);
                string relationship = isAdmin
                    ? "Other team"
                    : e.L1ManagerId == actorId
                        ? "Direct (L1)"
                        : "Skip-Level (L2+)";
                return new TeamGoalRowDto(
                    e.Id, e.EmployeeCode, e.FullName, e.Email, e.Designation, e.DepartmentName, e.Role,
                    e.L1ManagerId, e.L1ManagerName, relationship,
                    plan?.Status.ToString() ?? "NotStarted",
                    plan?.Kras.Count ?? 0,
                    plan?.Kras.Sum(k => k.Weightage) ?? 0m,
                    plan?.UpdatedAtUtc);
            })
            .OrderBy(r => r.FullName)
            .ToList();

        return new ServiceResult<List<TeamGoalRowDto>>(true, StatusCodes.Status200OK, rows);
    }

    public async Task<ServiceResult<List<AuditEventDto>>> GetTimelineAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid actorId,
        IReadOnlyCollection<string> actorRoles,
        CancellationToken ct = default)
    {
        bool isAdmin = actorRoles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
        bool isManager = actorRoles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase);
        if (targetEmployeeId != actorId && !isAdmin)
        {
            if (!isManager)
            {
                return new ServiceResult<List<AuditEventDto>>(false, StatusCodes.Status403Forbidden, Error: "Employees cannot view manager or peer timelines.");
            }

            CanManageDto canManage = await orgClient.CanManageAsync(actorId, targetEmployeeId, cycleId, ct);
            if (!canManage.CanManage)
            {
                return new ServiceResult<List<AuditEventDto>>(false, StatusCodes.Status403Forbidden, Error: "Access denied.");
            }
        }

        List<AuditEventDto> logs = await db.AuditLogs
            .Where(l => l.CycleId == cycleId && l.EmployeeId == targetEmployeeId)
            // The employee never sees 360° feedback activity about themselves (the old peer rows included).
            .Where(l => targetEmployeeId != actorId || !(l.Action.StartsWith("Feedback") || l.Action.StartsWith("Peer")))
            .OrderByDescending(l => l.CreatedAtUtc)
            .Select(l => new AuditEventDto(l.Id, l.ActorId, l.ActorRole, l.Action, l.Reason, l.CreatedAtUtc))
            .ToListAsync(ct);

        return new ServiceResult<List<AuditEventDto>>(true, StatusCodes.Status200OK, logs);
    }

    private async Task<GoalPlan?> LoadGoalPlanAsync(Guid cycleId, Guid employeeId, CancellationToken ct) =>
        await db.GoalPlans
            .Include(p => p.Kras.OrderBy(k => k.SortOrder)).ThenInclude(k => k.Kpis.OrderBy(kpi => kpi.SortOrder))
            .Include(p => p.Reviews.OrderByDescending(r => r.CreatedAtUtc))
            .FirstOrDefaultAsync(p => p.CycleId == cycleId && p.EmployeeId == employeeId, ct);

    private static GoalPlanDto ToDto(GoalPlan plan) =>
        new(
            plan.Id,
            plan.CycleId,
            plan.EmployeeId,
            plan.Status.ToString(),
            Math.Round(plan.Kras.Sum(k => k.Weightage), 2, MidpointRounding.AwayFromZero),
            plan.SubmittedAtUtc,
            plan.ApprovedAtUtc,
            plan.ApprovedBy,
            plan.LockedAtUtc,
            plan.UpdatedAtUtc,
            [.. plan.Kras.OrderBy(k => k.SortOrder).Select(k => new KraDto(
                k.Id, k.Title, k.Description, k.Weightage, k.SortOrder,
                [.. k.Kpis.OrderBy(kpi => kpi.SortOrder).Select(kpi => new KpiDto(
                    kpi.Id, kpi.MetricName, kpi.TargetValue, kpi.Unit, kpi.MeasurementMethod, kpi.SortOrder))]
            ))],
            [.. plan.Reviews.OrderByDescending(r => r.CreatedAtUtc).Select(r => new KraReviewDto(
                r.Id, r.ReviewerId, r.ReviewerName, r.ReviewerRole, r.Decision, r.Comment, r.CreatedAtUtc))]);

    private async Task SafePublishAsync<T>(T message, CancellationToken ct) where T : class
    {
        try
        {
            await publishEndpoint.Publish(message, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to publish event {EventType} to message broker; continuing transaction.", typeof(T).Name);
        }
    }
}
