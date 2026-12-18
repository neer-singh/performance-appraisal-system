using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;
using AppraisalService.Validators;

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
        IReadOnlyCollection<string> permissions,
        CancellationToken ct = default)
    {
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        bool isManager = Perm.Has(permissions, "goals.review");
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

        if (request.Kras is null || request.Kras.Count > cycle.MaxKras) // the minimum applies at submit, so drafts can be built up
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: $"A goal plan must contain between 1 and {cycle.MaxKras} goals.");
        }

        GoalPlan? plan = await db.GoalPlans
            .Include(p => p.Kras).ThenInclude(k => k.Kpis)
            .Include(p => p.Reviews)
            .FirstOrDefaultAsync(p => p.CycleId == cycleId && p.EmployeeId == employeeId, ct);

        string? beforeJson = null;

        // An empty save only makes sense to delete the last KRA of a saved plan.
        if (plan is null && request.Kras.Count == 0)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: $"A goal plan must contain between 1 and {cycle.MaxKras} goals.");
        }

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
                    Error: $"Goals in '{plan.Status}' state cannot be edited. Ask your manager for changes or an Admin to unlock.");
            }

            // Saving replaces the KRAs. In a draft the employee's own ratings against them are hard
            // deleted with them; anything a manager has rated is never removed.
            List<Guid> kraIds = plan.Kras.Select(k => k.Id).ToList();
            List<GoalSelfRating> selfRatings = await db.GoalSelfRatings.Where(r => kraIds.Contains(r.KraId)).ToListAsync(ct);
            if ((selfRatings.Count > 0 && plan.Status != GoalPlanStatus.Draft) ||
                await db.ManagerKraRatings.AnyAsync(r => kraIds.Contains(r.KraId), ct))
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                    Error: "These goals have already been rated, so they can no longer be changed.");
            }
            db.GoalSelfRatings.RemoveRange(selfRatings);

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
        // Weightage is no longer asked from people; split 100% equally so scoring still adds up.
        decimal equalShare = request.Kras.Count == 0 ? 0m : Math.Round(100m / request.Kras.Count, 2, MidpointRounding.AwayFromZero);
        foreach (KraInput kraIn in request.Kras)
        {
            var kra = new Kra
            {
                Id = Guid.NewGuid(),
                GoalPlanId = plan.Id,
                Title = kraIn.Title.Trim(),
                Description = kraIn.Description?.Trim() ?? string.Empty,
                Weightage = kraOrder == request.Kras.Count ? 100m - equalShare * (request.Kras.Count - 1) : equalShare,
                Category = kraIn.Category,
                Status = "NotStarted",
                SortOrder = kraOrder++
            };

            int kpiOrder = 1;
            foreach (KpiInput kpiIn in kraIn.Kpis ?? [])
            {
                var kpi = new Kpi
                {
                    Id = Guid.NewGuid(),
                    KraId = kra.Id,
                    MetricName = kpiIn.MetricName.Trim(),
                    TargetValue = kpiIn.TargetValue.Trim(),
                    Unit = kpiIn.Unit.Trim(),
                    MeasurementMethod = kpiIn.MeasurementMethod?.Trim() ?? string.Empty,
                    Direction = KpiUnits.NormalizeDirection(kpiIn.Direction),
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
                Error: "Please save your goal goals before submitting.",
                Errors: [$"At least {cycle.MinKras} goal(s) totaling 100.00% weightage are required."]);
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

    /// <summary>
    /// Changes the progress status of one approved goal. The employee can only move it forward and never after
    /// it is Completed; a manager (in their tree) or an Admin can set any status at any time.
    /// </summary>
    public async Task<ServiceResult<GoalPlanDto>> UpdateGoalStatusAsync(
        Guid cycleId,
        Guid kraId,
        Guid actorId,
        IReadOnlyCollection<string> permissions,
        string actorRole,
        string correlationId,
        UpdateGoalStatusRequest request,
        CancellationToken ct = default)
    {
        if (GoalOptions.StatusRank(request.Status) < 0)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: "Status must be NotStarted, InProgress or Completed.");
        }

        Kra? kra = await db.Kras.Include(k => k.GoalPlan).FirstOrDefaultAsync(k => k.Id == kraId && k.GoalPlan!.CycleId == cycleId, ct);
        if (kra?.GoalPlan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Goal not found.");
        }

        GoalPlan plan = kra.GoalPlan;
        if (plan.Status is not (GoalPlanStatus.Approved or GoalPlanStatus.Locked))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: "Progress can be updated only after your manager approves the goals.");
        }

        bool isOwner = plan.EmployeeId == actorId;
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        if (isOwner)
        {
            if (kra.Status == "Completed")
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                    Error: "A completed goal can be changed only by your manager or an admin.");
            }

            if (GoalOptions.StatusRank(request.Status) <= GoalOptions.StatusRank(kra.Status))
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                    Error: "Progress can only move forward: Not started, In progress, Completed.");
            }
        }
        else if (!isAdmin)
        {
            CanManageDto canManage = Perm.Has(permissions, "goals.review")
                ? await orgClient.CanManageAsync(actorId, plan.EmployeeId, cycleId, ct)
                : new CanManageDto(false, "None");
            if (!canManage.CanManage)
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                    Error: "Only the employee, their manager or an admin can change this goal's progress.");
            }
        }

        string before = kra.Status;
        kra.Status = request.Status;
        if (kra.Status != "Completed")
        {
            kra.ManagerRating = null;
        }

        plan.UpdatedAtUtc = DateTime.UtcNow;
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = actorRole,
            Action = "GoalStatusChanged",
            EntityType = nameof(Kra),
            EntityId = kra.Id,
            CycleId = cycleId,
            EmployeeId = plan.EmployeeId,
            BeforeJson = JsonSerializer.Serialize(new { Status = before }),
            AfterJson = JsonSerializer.Serialize(new { Status = kra.Status, kra.Title }),
            CorrelationId = correlationId
        });
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, plan.EmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    private static bool IsApprovedPlan(GoalPlan plan) => plan.Status is GoalPlanStatus.Approved or GoalPlanStatus.Locked;

    private static ServiceResult<GoalPlanDto> GoalError(int code, string message) => new(false, code, Error: message);

    private async Task<bool> IsManagerOrAdminAsync(
        IReadOnlyCollection<string> permissions, Guid actorId, Guid employeeId, Guid cycleId, CancellationToken ct)
    {
        if (Perm.Has(permissions, "people.read.all"))
        {
            return true;
        }

        return Perm.Has(permissions, "goals.review") && actorId != employeeId
            && (await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct)).CanManage;
    }

    private void AddGoalAudit(Guid actorId, string actorRole, string action, Kra kra, Guid cycleId, Guid employeeId, string correlationId, object after) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = actorRole,
            Action = action,
            EntityType = nameof(Kra),
            EntityId = kra.Id,
            CycleId = cycleId,
            EmployeeId = employeeId,
            BeforeJson = null,
            AfterJson = JsonSerializer.Serialize(after),
            CorrelationId = correlationId
        });

    /// <summary>The employee adds a new goal at any time, even after the plan is approved.</summary>
    public async Task<ServiceResult<GoalPlanDto>> AddGoalAsync(
        Guid cycleId, Guid employeeId, string actorRole, string correlationId, AddGoalRequest request, CancellationToken ct = default)
    {
        string title = request.Title?.Trim() ?? string.Empty;
        string description = request.Description?.Trim() ?? string.Empty;
        if (title.Length is 0 or > 200 || description.Length > 2000 || !GoalOptions.Categories.Contains(request.Category))
        {
            return GoalError(StatusCodes.Status400BadRequest, "A goal needs a title (up to 200 letters), a category and a short description.");
        }

        GoalPlan? plan = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        if (plan is null || !IsApprovedPlan(plan))
        {
            return GoalError(StatusCodes.Status409Conflict, "Use Save Draft and Submit until your first goals are approved.");
        }

        var kra = new Kra
        {
            Id = Guid.NewGuid(),
            GoalPlanId = plan.Id,
            Title = title,
            Description = description,
            Weightage = 0m,
            Category = request.Category,
            Status = "NotStarted",
            SortOrder = plan.Kras.Count == 0 ? 1 : plan.Kras.Max(k => k.SortOrder) + 1
        };
        db.Kras.Add(kra);
        plan.UpdatedAtUtc = DateTime.UtcNow;
        AddGoalAudit(employeeId, actorRole, "GoalAdded", kra, cycleId, employeeId, correlationId, new { kra.Title, kra.Category });
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    /// <summary>The employee asks to change an approved goal.</summary>
    public async Task<ServiceResult<GoalPlanDto>> RequestGoalEditAsync(
        Guid cycleId, Guid kraId, Guid actorId, string actorRole, string correlationId, GoalEditRequest request, CancellationToken ct = default)
    {
        string reason = request.Reason?.Trim() ?? string.Empty;
        if (reason.Length is 0 or > 1000)
        {
            return GoalError(StatusCodes.Status400BadRequest, "Tell your manager why you want to change this goal.");
        }

        Kra? kra = await db.Kras.Include(k => k.GoalPlan).FirstOrDefaultAsync(k => k.Id == kraId && k.GoalPlan!.CycleId == cycleId, ct);
        if (kra?.GoalPlan is null)
        {
            return GoalError(StatusCodes.Status404NotFound, "Goal not found.");
        }

        if (kra.GoalPlan.EmployeeId != actorId)
        {
            return GoalError(StatusCodes.Status403Forbidden, "Only the goal's owner can ask to change it.");
        }

        if (!IsApprovedPlan(kra.GoalPlan) || kra.EditRequestStatus != "None")
        {
            return GoalError(StatusCodes.Status409Conflict, "This goal cannot be sent for a change request right now.");
        }

        kra.EditRequestStatus = "Requested";
        kra.EditRequestReason = reason;
        AddGoalAudit(actorId, actorRole, "GoalEditRequested", kra, cycleId, actorId, correlationId, new { kra.Title, Reason = reason });
        OrgUserDto? employee = await orgClient.GetUserAsync(actorId, ct);
        await NotificationHelper.SendAsync(
            publishEndpoint,
            employee?.L1ManagerEmail,
            employee?.L1ManagerName,
            "GoalChangeRequested",
            $"Goal change request from {employee?.FullName}",
            "Goal change requested",
            $"{employee?.FullName} wants to change the goal \"{kra.Title}\". Reason: {reason}. Open Team Alignment to approve or reject.",
            Guid.NewGuid(),
            ct);
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, actorId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    /// <summary>The manager (or Admin) approves or rejects a goal change request.</summary>
    public async Task<ServiceResult<GoalPlanDto>> DecideGoalEditAsync(
        Guid cycleId, Guid kraId, Guid actorId, IReadOnlyCollection<string> permissions, string actorRole,
        string correlationId, GoalEditDecisionRequest request, CancellationToken ct = default)
    {
        Kra? kra = await db.Kras.Include(k => k.GoalPlan).FirstOrDefaultAsync(k => k.Id == kraId && k.GoalPlan!.CycleId == cycleId, ct);
        if (kra?.GoalPlan is null)
        {
            return GoalError(StatusCodes.Status404NotFound, "Goal not found.");
        }

        Guid employeeId = kra.GoalPlan.EmployeeId;
        if (!await IsManagerOrAdminAsync(permissions, actorId, employeeId, cycleId, ct))
        {
            return GoalError(StatusCodes.Status403Forbidden, "Only the employee's manager or an admin can decide this request.");
        }

        if (kra.EditRequestStatus != "Requested")
        {
            return GoalError(StatusCodes.Status409Conflict, "There is no change request waiting on this goal.");
        }

        kra.EditRequestStatus = request.Approve ? "Approved" : "None";
        AddGoalAudit(actorId, actorRole, request.Approve ? "GoalEditApproved" : "GoalEditRejected", kra, cycleId, employeeId, correlationId, new { kra.Title });
        OrgUserDto? owner = await orgClient.GetUserAsync(employeeId, ct);
        await NotificationHelper.SendAsync(
            publishEndpoint,
            owner?.Email,
            owner?.FullName,
            request.Approve ? "GoalChangeApproved" : "GoalChangeRejected",
            request.Approve ? "Your goal change was approved" : "Your goal change was not approved",
            request.Approve ? "Goal change approved" : "Goal change not approved",
            request.Approve
                ? $"You can now edit the goal \"{kra.Title}\" in My Goals."
                : $"Your request to change the goal \"{kra.Title}\" was not approved.",
            Guid.NewGuid(),
            ct);
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    /// <summary>The employee changes a goal after the manager approved the change request.</summary>
    public async Task<ServiceResult<GoalPlanDto>> EditGoalAsync(
        Guid cycleId, Guid kraId, Guid actorId, IReadOnlyCollection<string> permissions, string actorRole,
        string correlationId, EditGoalRequest request, CancellationToken ct = default)
    {
        string title = request.Title?.Trim() ?? string.Empty;
        string description = request.Description?.Trim() ?? string.Empty;
        if (title.Length is 0 or > 200 || description.Length > 2000 || !GoalOptions.Categories.Contains(request.Category))
        {
            return GoalError(StatusCodes.Status400BadRequest, "A goal needs a title (up to 200 letters), a category and a short description.");
        }

        Kra? kra = await db.Kras.Include(k => k.GoalPlan).FirstOrDefaultAsync(k => k.Id == kraId && k.GoalPlan!.CycleId == cycleId, ct);
        if (kra?.GoalPlan is null)
        {
            return GoalError(StatusCodes.Status404NotFound, "Goal not found.");
        }

        Guid employeeId = kra.GoalPlan.EmployeeId;
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        if (employeeId != actorId && !isAdmin)
        {
            return GoalError(StatusCodes.Status403Forbidden, "Only the goal's owner or an admin can change this goal.");
        }

        if (!isAdmin && kra.EditRequestStatus != "Approved")
        {
            return GoalError(StatusCodes.Status409Conflict, "Ask your manager to approve a change first.");
        }

        string before = kra.Title;
        kra.Title = title;
        kra.Description = description;
        kra.Category = request.Category;
        kra.EditRequestStatus = "None";
        kra.EditRequestReason = null;
        kra.GoalPlan.UpdatedAtUtc = DateTime.UtcNow;
        AddGoalAudit(actorId, actorRole, "GoalEdited", kra, cycleId, employeeId, correlationId, new { Before = before, kra.Title, kra.Category });
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, employeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    /// <summary>Manager (in their tree) or Admin rates a Completed goal from 1 to 5.</summary>
    public async Task<ServiceResult<GoalPlanDto>> RateGoalAsync(
        Guid cycleId,
        Guid kraId,
        Guid actorId,
        IReadOnlyCollection<string> permissions,
        string actorRole,
        string correlationId,
        RateGoalRequest request,
        CancellationToken ct = default)
    {
        if (request.Rating is < 1 or > 5)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: "Rating must be between 1 and 5.");
        }

        Kra? kra = await db.Kras.Include(k => k.GoalPlan).FirstOrDefaultAsync(k => k.Id == kraId && k.GoalPlan!.CycleId == cycleId, ct);
        if (kra?.GoalPlan is null)
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status404NotFound, Error: "Goal not found.");
        }

        GoalPlan plan = kra.GoalPlan;
        if (plan.EmployeeId == actorId && !Perm.Has(permissions, "people.read.all"))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                Error: "You cannot rate your own goal.");
        }

        if (!Perm.Has(permissions, "people.read.all"))
        {
            CanManageDto canManage = Perm.Has(permissions, "goals.review")
                ? await orgClient.CanManageAsync(actorId, plan.EmployeeId, cycleId, ct)
                : new CanManageDto(false, "None");
            if (!canManage.CanManage)
            {
                return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden,
                    Error: "Only the employee's manager or an admin can rate this goal.");
            }
        }

        if (kra.Status != "Completed")
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status409Conflict,
                Error: "A goal can be rated only after it is completed.");
        }

        int? before = kra.ManagerRating;
        kra.ManagerRating = request.Rating;
        plan.UpdatedAtUtc = DateTime.UtcNow;
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = actorRole,
            Action = "GoalRated",
            EntityType = nameof(Kra),
            EntityId = kra.Id,
            CycleId = cycleId,
            EmployeeId = plan.EmployeeId,
            BeforeJson = JsonSerializer.Serialize(new { Rating = before }),
            AfterJson = JsonSerializer.Serialize(new { Rating = kra.ManagerRating, kra.Title }),
            CorrelationId = correlationId
        });
        await db.SaveChangesAsync(ct);

        GoalPlan? saved = await LoadGoalPlanAsync(cycleId, plan.EmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(saved!));
    }

    public async Task<ServiceResult<GoalPlanDto>> ReviewAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid reviewerId,
        string reviewerName,
        IReadOnlyCollection<string> permissions,
        string correlationId,
        ReviewGoalPlanRequest request,
        CancellationToken ct = default)
    {
        bool isAdminRole = Perm.Has(permissions, "people.read.all");
        bool isManagerRole = Perm.Has(permissions, "goals.review");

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

        List<KraCommentInput> kraComments = (request.KraComments ?? [])
            .Where(c => !string.IsNullOrWhiteSpace(c.Comment)).ToList();
        if (kraComments.Any(c => plan.Kras.All(k => k.Id != c.KraId)))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status400BadRequest,
                Error: "A comment refers to a goal that is not in this plan.");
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

        var review = new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = plan.Id,
            ReviewerId = reviewerId,
            ReviewerName = string.IsNullOrWhiteSpace(reviewerName) ? canManage.Relationship + " Manager" : reviewerName,
            ReviewerRole = canManage.Relationship,
            Decision = request.Decision,
            Comment = request.Comment?.Trim()
        };
        foreach (KraCommentInput input in kraComments)
        {
            Kra kra = plan.Kras.First(k => k.Id == input.KraId);
            review.KraComments.Add(new KraFeedback
            {
                Id = Guid.NewGuid(),
                KraReviewId = review.Id,
                KraId = kra.Id,
                KraTitle = kra.Title,
                Comment = input.Comment.Trim()
            });
        }

        db.KraReviews.Add(review);
        string feedbackSummary = string.Join("\n", review.KraComments.Select(c => $"{c.KraTitle}: {c.Comment}"));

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
            Reason = review.KraComments.Count > 0 ? $"{review.KraComments.Count} goal comment(s)" : request.Comment?.Trim(),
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
            Comment = feedbackSummary.Length > 0 ? feedbackSummary : request.Comment?.Trim()
        }, ct);

        await db.SaveChangesAsync(ct);

        GoalPlan? refreshed = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(refreshed!));
    }

    public async Task<ServiceResult<GoalPlanDto>> LockAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid hrActorId,
        IReadOnlyCollection<string> permissions,
        string correlationId,
        CancellationToken ct = default)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden, Error: "You do not have permission to lock goal plans.");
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
        IReadOnlyCollection<string> permissions,
        string correlationId,
        UnlockGoalPlanRequest request,
        CancellationToken ct = default)
    {
        if (!Perm.Has(permissions, "cycles.manage"))
        {
            return new ServiceResult<GoalPlanDto>(false, StatusCodes.Status403Forbidden, Error: "You do not have permission to unlock goals.");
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
            UnlockedByHrName = string.IsNullOrWhiteSpace(hrActorName) ? "Admin" : hrActorName,
            Reason = request.Reason.Trim()
        }, ct);

        await db.SaveChangesAsync(ct);

        GoalPlan? refreshed = await LoadGoalPlanAsync(cycleId, targetEmployeeId, ct);
        return new ServiceResult<GoalPlanDto>(true, StatusCodes.Status200OK, ToDto(refreshed!));
    }

    public async Task<ServiceResult<List<TeamGoalRowDto>>> GetTeamGoalsAsync(
        Guid cycleId,
        Guid actorId,
        IReadOnlyCollection<string> permissions,
        CancellationToken ct = default)
    {
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        bool isManager = Perm.Has(permissions, "goals.review");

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
                    plan?.UpdatedAtUtc,
                    e.JoinedAtUtc);
            })
            .OrderBy(r => r.FullName)
            .ToList();

        return new ServiceResult<List<TeamGoalRowDto>>(true, StatusCodes.Status200OK, rows);
    }

    public async Task<ServiceResult<List<AuditEventDto>>> GetTimelineAsync(
        Guid cycleId,
        Guid targetEmployeeId,
        Guid actorId,
        IReadOnlyCollection<string> permissions,
        CancellationToken ct = default)
    {
        bool isAdmin = Perm.Has(permissions, "people.read.all");
        bool isManager = Perm.Has(permissions, "goals.review");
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
            // The employee never sees 360° feedback or pay decision activity about themselves.
            .Where(l => targetEmployeeId != actorId || !(l.Action.StartsWith("Feedback") || l.Action.StartsWith("Peer") || l.Action.StartsWith("Compensation")))
            .OrderByDescending(l => l.CreatedAtUtc)
            .Select(l => new AuditEventDto(l.Id, l.ActorId, l.ActorRole, l.Action, l.Reason, l.CreatedAtUtc))
            .ToListAsync(ct);

        return new ServiceResult<List<AuditEventDto>>(true, StatusCodes.Status200OK, logs);
    }

    private async Task<GoalPlan?> LoadGoalPlanAsync(Guid cycleId, Guid employeeId, CancellationToken ct) =>
        await db.GoalPlans
            .Include(p => p.Kras.OrderBy(k => k.SortOrder)).ThenInclude(k => k.Kpis.OrderBy(kpi => kpi.SortOrder))
            .Include(p => p.Reviews.OrderByDescending(r => r.CreatedAtUtc)).ThenInclude(r => r.KraComments)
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
                    kpi.Id, kpi.MetricName, kpi.TargetValue, kpi.Unit, kpi.MeasurementMethod, kpi.SortOrder, kpi.Direction))],
                k.Category, k.Status, k.ManagerRating, k.EditRequestStatus, k.EditRequestReason
            ))],
            [.. plan.Reviews.OrderByDescending(r => r.CreatedAtUtc).Select(r => new KraReviewDto(
                r.Id, r.ReviewerId, r.ReviewerName, r.ReviewerRole, r.Decision, r.Comment, r.CreatedAtUtc,
                [.. r.KraComments.Select(c => new KraCommentDto(c.KraId, c.KraTitle, c.Comment))]))]);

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
