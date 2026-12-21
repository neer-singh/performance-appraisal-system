using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

public sealed class PipService(AppraisalDbContext db, IOrgClient org, IPublishEndpoint? publishEndpoint = null)
{
    private const int MaxSteps = 12;

    private static readonly JsonSerializerOptions AuditJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly int[] sourceArray = [30, 60, 90];

    public async Task<ServiceResult<List<PipPlanDto>>> GetEmployeePlansAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        ServiceResult<List<PipPlanDto>>? access = await CheckAccess<List<PipPlanDto>>(employeeId, actorId, cycleId, permissions, ct);
        if (access is not null)
        {
            return access;
        }

        await AutoAcknowledgeOverdueAsync(cycleId, employeeId, ct);
        bool viewerIsEmployee = actorId == employeeId && !Perm.Has(permissions, "people.read.all");
        List<PipPlan> plans = await db.PipPlans.Include(x => x.Milestones)
            .Where(x => x.CycleId == cycleId && x.EmployeeId == employeeId
                        && (!viewerIsEmployee || x.CosignedAtUtc != null))
            .OrderByDescending(x => x.StartedAtUtc).ToListAsync(ct);
        var result = new List<PipPlanDto>(plans.Count);
        foreach (PipPlan? plan in plans)
        {
            result.Add(await ToDtoAsync(plan, ct));
        }

        return Ok(result);
    }

    public async Task<ServiceResult<PipPlanDto>> CreateAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions,
        CreatePipRequest request, CancellationToken ct)
    {
        ServiceResult<PipPlanDto>? managerOrAdmin = await CheckManagerOrAdmin<PipPlanDto>(employeeId, actorId, cycleId, permissions, ct);
        if (managerOrAdmin is not null)
        {
            return managerOrAdmin;
        }

        if (await org.GetCycleAsync(cycleId, ct) is null || await org.GetUserAsync(employeeId, ct) is null)
        {
            return NotFound<PipPlanDto>("Cycle or employee not found.");
        }

        if (!ValidText(request.Goal, 1000) || !ValidText(request.SuccessCriteria, 4000) ||
            request.Steps is not { Count: >= 1 and <= MaxSteps } ||
            request.Steps.Any(x => !ValidText(x.Objective, 1000)))
        {
            return Bad<PipPlanDto>($"Goal, success criteria and 1 to {MaxSteps} steps are required and must fit their field limits.");
        }

        if (request.Steps.Any(x => x.StartDate == default || x.EndDate < x.StartDate))
        {
            return Bad<PipPlanDto>("Every step needs a start date and an end date that is not before it.");
        }

        if (await db.PipPlans.AnyAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId &&
                                           (x.Status == PipStatus.PendingApprovals || x.Status == PipStatus.Active), ct))
        {
            return Conflict<PipPlanDto>("An open improvement plan already exists for this employee and cycle.");
        }

        DateTime started = DateTime.UtcNow;
        bool createdByAdmin = Perm.Has(permissions, "pip.cosign");
        var plan = new PipPlan
        {
            Id = Guid.NewGuid(),
            CycleId = cycleId,
            EmployeeId = employeeId,
            CreatedById = actorId,
            Goal = request.Goal.Trim(),
            SuccessCriteria = request.SuccessCriteria.Trim(),
            StartedAtUtc = started,
            CosignedById = createdByAdmin ? actorId : null,
            CosignedAtUtc = createdByAdmin ? started : null
        };
        foreach ((PipStepInput step, int index) in request.Steps.OrderBy(x => x.StartDate).Select((step, index) => (step, index)))
        {
            plan.Milestones.Add(new PipMilestone
            {
                Id = Guid.NewGuid(),
                PipPlanId = plan.Id,
                DayNumber = index + 1,
                StartDate = step.StartDate,
                DueAtUtc = step.EndDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc),
                Objective = step.Objective.Trim()
            });
        }
        db.PipPlans.Add(plan);
        AddAudit(plan, actorId, "Created", null, new { plan.Status, plan.Goal, Steps = plan.Milestones.Count });
        if (createdByAdmin)
        {
            AddAudit(plan, actorId, "AdminApproved", null, new { plan.CosignedById, plan.CosignedAtUtc, plan.Status });
        }
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? employee = await org.GetUserAsync(employeeId, ct);
        if (createdByAdmin)
        {
            await SendPlanSharedAsync(employee, ct);
        }

        if (!createdByAdmin)
        {
            await NotificationHelper.NotifyAdminsAsync(
                publishEndpoint,
                org,
                actorId,
                cycleId,
                "PipHrCosignRequired",
                $"[Confidential] Approval needed: improvement plan for {employee?.FullName}",
                "Improvement plan waiting for your approval",
                $"A manager created a 30/60/90-day improvement plan for {employee?.FullName}. The employee can see it only after you approve it.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict<PipPlanDto>("An open improvement plan already exists or was concurrently created."); }

        return Ok(await ToDtoAsync(plan, ct));
    }

    public async Task<ServiceResult<PipPlanDto>> AcknowledgeAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> permissions,
        PipAcknowledgementRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("Improvement plan not found.");
        }

        if (actorId != plan.EmployeeId || !Perm.Has(permissions, "pip.read"))
        {
            return Forbidden<PipPlanDto>("Only the target employee may digitally acknowledge this improvement plan.");
        }

        if (plan.CosignedAtUtc is null)
        {
            return Conflict<PipPlanDto>("This improvement plan is still waiting for admin approval.");
        }

        if (plan.Status != PipStatus.PendingApprovals || plan.EmployeeAcknowledgedAtUtc is not null)
        {
            return Conflict<PipPlanDto>("This improvement plan cannot be acknowledged in its current state.");
        }

        if (!ValidText(request.Acknowledgement, 2000))
        {
            return Bad<PipPlanDto>("Acknowledgement is required and must be at most 2000 characters.");
        }

        var before = new { plan.EmployeeAcknowledgedAtUtc, plan.Status };
        plan.EmployeeAcknowledgement = request.Acknowledgement.Trim();
        plan.EmployeeAcknowledgedAtUtc = DateTime.UtcNow;
        plan.Version++;
        AddAudit(plan, actorId, "EmployeeAcknowledged", before,
            new { plan.EmployeeAcknowledgedAtUtc, plan.Status });
        ActivateIfReady(plan, actorId);
        return await SavePlanAsync(plan, ct);
    }

    public async Task<ServiceResult<PipPlanDto>> CosignAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("Improvement plan not found.");
        }

        if (!Perm.Has(permissions, "pip.cosign") || actorId == plan.EmployeeId || actorId == plan.CreatedById)
        {
            return Forbidden<PipPlanDto>("A separate Admin user must approve the improvement plan.");
        }

        if (plan.Status != PipStatus.PendingApprovals || plan.CosignedAtUtc is not null)
        {
            return Conflict<PipPlanDto>("This improvement plan cannot be approved in its current state.");
        }

        var before = new { plan.CosignedAtUtc, plan.Status };
        plan.CosignedById = actorId;
        plan.CosignedAtUtc = DateTime.UtcNow;
        plan.Version++;
        AddAudit(plan, actorId, "AdminApproved", before, new { plan.CosignedById, plan.CosignedAtUtc, plan.Status });
        OrgUserDto? employee = await org.GetUserAsync(plan.EmployeeId, ct);
        await SendPlanSharedAsync(employee, ct);
        ActivateIfReady(plan, actorId);
        return await SavePlanAsync(plan, ct);
    }

    public async Task<ServiceResult<PipMilestoneDto>> UpdateMilestoneAsync(
        Guid cycleId, Guid planId, Guid milestoneId, Guid actorId, IReadOnlyCollection<string> permissions,
        UpdatePipMilestoneRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipMilestoneDto>("Improvement plan not found.");
        }

        ServiceResult<PipMilestoneDto>? access = await CheckAccess<PipMilestoneDto>(plan.EmployeeId, actorId, cycleId, permissions, ct);
        if (access is not null)
        {
            return access;
        }

        if (actorId == plan.EmployeeId)
        {
            return Forbidden<PipMilestoneDto>("Your manager or Admin updates your milestones.");
        }

        PipMilestone? milestone = await db.PipMilestones.FirstOrDefaultAsync(
            x => x.PipPlanId == planId && x.Id == milestoneId, ct);
        if (milestone is null)
        {
            return NotFound<PipMilestoneDto>("Milestone not found.");
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipMilestoneDto>("Milestones can be updated only while the improvement plan is active.");
        }

        if (!Enum.GetNames<PipMilestoneStatus>().Contains(request.Status, StringComparer.OrdinalIgnoreCase) ||
            !Enum.TryParse<PipMilestoneStatus>(request.Status, true, out PipMilestoneStatus next))
        {
            return Bad<PipMilestoneDto>("Milestone status must be Pending, InProgress, or Completed.");
        }

        if (milestone.Status == PipMilestoneStatus.Completed && next != PipMilestoneStatus.Completed)
        {
            return Conflict<PipMilestoneDto>("A completed milestone cannot be reopened.");
        }

        if (request.Objective is not null && (!Perm.Has(permissions, "pip.manage") || !ValidText(request.Objective, 1000)))
        {
            return Bad<PipMilestoneDto>("Only managers or Admin may revise a non-empty objective of at most 1000 characters.");
        }

        var before = new { milestone.Status, milestone.Objective, milestone.CompletedAtUtc };
        milestone.Status = next;
        if (request.Objective is not null)
        {
            milestone.Objective = request.Objective.Trim();
        }

        milestone.CompletedAtUtc = next == PipMilestoneStatus.Completed
            ? milestone.CompletedAtUtc ?? DateTime.UtcNow : null;
        milestone.Version++;
        plan.Version++;
        AddAudit(plan, actorId, "MilestoneUpdated", before,
            new { milestone.DayNumber, milestone.Status, milestone.Objective, milestone.CompletedAtUtc });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException) { return Conflict<PipMilestoneDto>("Someone else changed this improvement plan. Please reload and try again."); }
        return Ok(ToDto(milestone));
    }

    public async Task<ServiceResult<PipCheckInDto>> AddCheckInAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> permissions,
        CreatePipCheckInRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipCheckInDto>("Improvement plan not found.");
        }

        ServiceResult<PipCheckInDto>? access = await CheckAccess<PipCheckInDto>(plan.EmployeeId, actorId, cycleId, permissions, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipCheckInDto>("Check-ins can be added only while the improvement plan is active.");
        }

        if (!ValidText(request.Note, 4000))
        {
            return Bad<PipCheckInDto>("Check-in note is required and must be at most 4000 characters.");
        }

        if (request.MilestoneId.HasValue && !await db.PipMilestones.AnyAsync(
                x => x.Id == request.MilestoneId.Value && x.PipPlanId == planId, ct))
        {
            return Bad<PipCheckInDto>("Milestone does not belong to this improvement plan.");
        }

        var checkIn = new PipCheckIn
        {
            Id = Guid.NewGuid(),
            PipPlanId = planId,
            PipMilestoneId = request.MilestoneId,
            AuthorId = actorId,
            Note = request.Note.Trim()
        };
        db.PipCheckIns.Add(checkIn);
        plan.Version++;
        AddAudit(plan, actorId, "CheckInAdded", null, new { checkIn.Id, checkIn.PipMilestoneId, checkIn.AuthorId });
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Conflict<PipCheckInDto>("Someone else changed this improvement plan. Please reload and try again."); }
        return Ok(ToDto(checkIn));
    }

    public async Task<ServiceResult<PipPlanDto>> CompleteAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> permissions,
        PipDecisionRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("Improvement plan not found.");
        }

        ServiceResult<PipPlanDto>? access = await CheckManagerOrAdmin<PipPlanDto>(plan.EmployeeId, actorId, cycleId, permissions, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipPlanDto>("Only an active improvement plan can be completed.");
        }

        List<PipMilestone> milestones = await db.PipMilestones.Where(x => x.PipPlanId == planId).ToListAsync(ct);
        if (milestones.Count == 0 || milestones.Any(x => x.Status != PipMilestoneStatus.Completed))
        {
            return Conflict<PipPlanDto>("All steps must be completed before closing the improvement plan.");
        }

        if (!ValidText(request.Reason, 1000))
        {
            return Bad<PipPlanDto>("Completion reason is required.");
        }

        PipStatus previous = plan.Status;
        plan.Status = PipStatus.Completed;
        plan.Version++;
        AddAudit(plan, actorId, "Completed", new { Status = previous },
            new { plan.Status, Reason = request.Reason.Trim() });
        return await SavePlanAsync(plan, ct);
    }

    public async Task<ServiceResult<PipPlanDto>> CancelAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> permissions,
        PipDecisionRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("Improvement plan not found.");
        }

        ServiceResult<PipPlanDto>? access = await CheckManagerOrAdmin<PipPlanDto>(plan.EmployeeId, actorId, cycleId, permissions, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status is PipStatus.Completed or PipStatus.Cancelled)
        {
            return Conflict<PipPlanDto>("This improvement plan is already closed.");
        }

        if (!ValidText(request.Reason, 1000))
        {
            return Bad<PipPlanDto>("Cancellation reason is required.");
        }

        PipStatus previous = plan.Status;
        plan.Status = PipStatus.Cancelled;
        plan.Version++;
        AddAudit(plan, actorId, "Cancelled", new { Status = previous },
            new { plan.Status, Reason = request.Reason.Trim() });
        return await SavePlanAsync(plan, ct);
    }

    private async Task SendPlanSharedAsync(OrgUserDto? employee, CancellationToken ct) =>
        await NotificationHelper.SendAsync(
            publishEndpoint,
            employee?.Email,
            employee?.FullName,
            "PipCreated",
            "[Confidential] Action needed: your Improvement Plan",
            "Improvement Plan shared with you",
            "A confidential Improvement Plan with dated steps has been shared with you. Please read and acknowledge it in Improvement Plans. If you do nothing, it is acknowledged automatically after 48 hours.",
            Guid.NewGuid(),
            ct);

    /// <summary>Background sweep: acknowledges every approved plan that has waited more than 48 hours.</summary>
    public async Task<int> AutoAcknowledgeAllOverdueAsync(CancellationToken ct)
    {
        DateTime cutoff = DateTime.UtcNow.AddHours(-48);
        var pairs = await db.PipPlans.AsNoTracking()
            .Where(x => x.Status == PipStatus.PendingApprovals && x.CosignedAtUtc != null && x.CosignedAtUtc <= cutoff
                        && x.EmployeeAcknowledgedAtUtc == null)
            .Select(x => new { x.CycleId, x.EmployeeId }).Distinct().ToListAsync(ct);
        foreach (var pair in pairs)
        {
            await AutoAcknowledgeOverdueAsync(pair.CycleId, pair.EmployeeId, ct);
        }

        return pairs.Count;
    }

    /// <summary>An approved plan the employee has not acknowledged within 48 hours counts as acknowledged.</summary>
    private async Task AutoAcknowledgeOverdueAsync(Guid cycleId, Guid employeeId, CancellationToken ct)
    {
        DateTime cutoff = DateTime.UtcNow.AddHours(-48);
        List<PipPlan> overdue = await db.PipPlans.Include(x => x.Milestones)
            .Where(x => x.CycleId == cycleId && x.EmployeeId == employeeId && x.Status == PipStatus.PendingApprovals
                        && x.CosignedAtUtc != null && x.CosignedAtUtc <= cutoff && x.EmployeeAcknowledgedAtUtc == null)
            .ToListAsync(ct);
        foreach (PipPlan plan in overdue)
        {
            var before = new { plan.EmployeeAcknowledgedAtUtc, plan.Status };
            plan.EmployeeAcknowledgement = "Automatically acknowledged after 48 hours.";
            plan.EmployeeAcknowledgedAtUtc = DateTime.UtcNow;
            plan.Version++;
            AddAudit(plan, employeeId, "AutoAcknowledged", before, new { plan.EmployeeAcknowledgedAtUtc, plan.Status });
            ActivateIfReady(plan, employeeId);
            await SavePlanAsync(plan, ct);
        }
    }

    private async Task<ServiceResult<PipPlanDto>> SavePlanAsync(PipPlan plan, CancellationToken ct)
    {
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        if (plan.Status == PipStatus.Active)
        {
            OrgUserDto? employee = await org.GetUserAsync(plan.EmployeeId, ct);
            var corr = Guid.NewGuid();
            await NotificationHelper.SendAsync(
                publishEndpoint,
                employee?.Email,
                employee?.FullName,
                "PipActivated",
                "[Confidential] Your Improvement Plan is now active",
                "Improvement Plan active",
                "Your improvement plan is acknowledged and active. Your step dates are shown in the plan.",
                corr,
                ct);
            await NotificationHelper.SendAsync(
                publishEndpoint,
                employee?.L1ManagerEmail,
                employee?.L1ManagerName,
                "PipActivated",
                $"[Confidential] Improvement Plan active for {employee?.FullName}",
                "Team member Improvement Plan active",
                $"{employee?.FullName}'s improvement plan is acknowledged and active. Coaching check-ins and milestone tracking are now open.",
                corr,
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Conflict<PipPlanDto>("Someone else changed this improvement plan. Please reload and try again."); }

        return Ok(await ToDtoAsync(plan, ct));
    }

    private async Task<PipPlan?> FindPlanAsync(Guid cycleId, Guid planId, CancellationToken ct) =>
        await db.PipPlans.Include(x => x.Milestones)
            .FirstOrDefaultAsync(x => x.Id == planId && x.CycleId == cycleId, ct);

    private async Task<PipPlanDto> ToDtoAsync(PipPlan plan, CancellationToken ct)
    {
        List<PipCheckIn> checkIns = await db.PipCheckIns.Where(x => x.PipPlanId == plan.Id)
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        return new PipPlanDto(plan.Id, plan.CycleId, plan.EmployeeId, plan.CreatedById, plan.Goal,
            plan.SuccessCriteria, plan.Status.ToString(), plan.StartedAtUtc, plan.ActivatedAtUtc,
            plan.EmployeeAcknowledgedAtUtc, plan.EmployeeAcknowledgement, plan.CosignedById, plan.CosignedAtUtc,
            [.. plan.Milestones.OrderBy(x => x.DayNumber).Select(ToDto)], [.. checkIns.Select(ToDto)]);
    }

    private void ActivateIfReady(PipPlan plan, Guid actorId)
    {
        if (plan.EmployeeAcknowledgedAtUtc is null || plan.CosignedAtUtc is null)
        {
            return;
        }

        plan.StartedAtUtc = DateTime.UtcNow;
        plan.Status = PipStatus.Active;
        plan.ActivatedAtUtc = DateTime.UtcNow;
        // Older plans count 30, 60 and 90 days from activation; dated steps keep their own dates.
        foreach (PipMilestone milestone in plan.Milestones.Where(x => x.StartDate is null))
        {
            milestone.DueAtUtc = plan.StartedAtUtc.AddDays(milestone.DayNumber);
        }

        plan.Version++;
        AddAudit(plan, actorId, "Activated", new { Status = PipStatus.PendingApprovals },
            new
            {
                plan.Status,
                plan.StartedAtUtc,
                plan.ActivatedAtUtc,
                MilestoneDueDates = plan.Milestones.OrderBy(x => x.DayNumber)
                    .Select(x => new { x.DayNumber, x.DueAtUtc })
            });
    }

    private static void AddAudit(PipPlan plan, Guid actorId, string action, object? before, object after) =>
        plan.AuditEntries.Add(new PipAuditEntry
        {
            Id = Guid.NewGuid(),
            PipPlanId = plan.Id,
            CycleId = plan.CycleId,
            EmployeeId = plan.EmployeeId,
            ActorId = actorId,
            Action = action,
            BeforeJson = JsonSerializer.Serialize(before, AuditJsonOptions),
            AfterJson = JsonSerializer.Serialize(after, AuditJsonOptions)
        });

    private async Task<ServiceResult<T>?> CheckAccess<T>(
        Guid employeeId, Guid actorId, Guid cycleId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (Perm.Has(permissions, "people.read.all"))
        {
            return null;
        }

        if (actorId == employeeId)
        {
            return Perm.Has(permissions, "pip.read") ? null : Forbidden<T>("You do not have permission to view improvement plan records.");
        }

        if (!Perm.Has(permissions, "pip.manage"))
        {
            return Forbidden<T>("Only the target employee, assigned manager, or Admin may access improvement plan records.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage &&
               (string.Equals(relation.Relationship, "L1", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(relation.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            ? null
            : Forbidden<T>("Only the target employee's assigned manager or senior manager may access improvement plan records.");
    }

    private async Task<ServiceResult<T>?> CheckManagerOrAdmin<T>(
        Guid employeeId, Guid actorId, Guid cycleId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (Perm.Has(permissions, "people.read.all") && actorId != employeeId)
        {
            return null;
        }

        if (!Perm.Has(permissions, "pip.manage") || actorId == employeeId)
        {
            return Forbidden<T>("Only the assigned manager, senior manager or an Admin can do this.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage &&
               (string.Equals(relation.Relationship, "L1", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(relation.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            ? null
            : Forbidden<T>("Only the target employee's assigned manager or senior manager may perform this action.");
    }

    private static bool ValidText(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= maxLength;
    private static PipMilestoneDto ToDto(PipMilestone item) =>
        new(item.Id, item.DayNumber, item.DueAtUtc, item.Objective, item.Status.ToString(), item.CompletedAtUtc, item.StartDate);
    private static PipCheckInDto ToDto(PipCheckIn item) =>
        new(item.Id, item.PipMilestoneId, item.AuthorId, item.Note, item.CreatedAtUtc);
    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Bad<T>(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);
    private static ServiceResult<T> Forbidden<T>(string message) => new(false, StatusCodes.Status403Forbidden, Error: message);
    private static ServiceResult<T> Conflict<T>(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
    private static ServiceResult<T> NotFound<T>(string message) => new(false, StatusCodes.Status404NotFound, Error: message);
}
