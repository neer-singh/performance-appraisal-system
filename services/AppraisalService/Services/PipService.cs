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
    private static readonly JsonSerializerOptions AuditJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly int[] sourceArray = [30, 60, 90];

    public async Task<ServiceResult<List<PipPlanDto>>> GetEmployeePlansAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        ServiceResult<List<PipPlanDto>>? access = await CheckAccess<List<PipPlanDto>>(employeeId, actorId, cycleId, roles, ct);
        if (access is not null)
        {
            return access;
        }

        List<PipPlan> plans = await db.PipPlans.Include(x => x.Milestones)
            .Where(x => x.CycleId == cycleId && x.EmployeeId == employeeId)
            .OrderByDescending(x => x.StartedAtUtc).ToListAsync(ct);
        var result = new List<PipPlanDto>(plans.Count);
        foreach (PipPlan? plan in plans)
        {
            result.Add(await ToDtoAsync(plan, ct));
        }

        return Ok(result);
    }

    public async Task<ServiceResult<PipPlanDto>> CreateAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles,
        CreatePipRequest request, CancellationToken ct)
    {
        ServiceResult<PipPlanDto>? managerOrAdmin = await CheckManagerOrAdmin<PipPlanDto>(employeeId, actorId, cycleId, roles, ct);
        if (managerOrAdmin is not null)
        {
            return managerOrAdmin;
        }

        if (await org.GetCycleAsync(cycleId, ct) is null || await org.GetUserAsync(employeeId, ct) is null)
        {
            return NotFound<PipPlanDto>("Cycle or employee not found.");
        }

        if (!ValidText(request.Goal, 1000) || !ValidText(request.SuccessCriteria, 4000) ||
            !ValidText(request.Day30Objective, 1000) || !ValidText(request.Day60Objective, 1000) ||
            !ValidText(request.Day90Objective, 1000))
        {
            return Bad<PipPlanDto>("Goal, success criteria, and all three milestone objectives are required and must fit their field limits.");
        }

        if (await db.PipPlans.AnyAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId &&
                                           (x.Status == PipStatus.PendingApprovals || x.Status == PipStatus.Active), ct))
        {
            return Conflict<PipPlanDto>("An open PIP already exists for this employee and cycle.");
        }

        DateTime started = DateTime.UtcNow;
        bool createdByAdmin = IsHrAdmin(roles);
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
        string[] objectives = [request.Day30Objective.Trim(), request.Day60Objective.Trim(), request.Day90Objective.Trim()];
        foreach ((int day, int index) in sourceArray.Select((day, index) => (day, index)))
        {
            plan.Milestones.Add(new PipMilestone
            {
                Id = Guid.NewGuid(),
                PipPlanId = plan.Id,
                DayNumber = day,
                DueAtUtc = started.AddDays(day),
                Objective = objectives[index]
            });
        }
        db.PipPlans.Add(plan);
        AddAudit(plan, actorId, "Created", null, new { plan.Status, plan.Goal, Milestones = new[] { 30, 60, 90 } });
        if (createdByAdmin)
        {
            AddAudit(plan, actorId, "HrCosigned", null, new { plan.CosignedById, plan.CosignedAtUtc, plan.Status });
        }
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? employee = await org.GetUserAsync(employeeId, ct);
        await NotificationHelper.SendAsync(
            publishEndpoint,
            employee?.Email,
            employee?.FullName,
            "PipCreated",
            "[Confidential] Action Required: Growth & Coaching Plan (PIP)",
            "Confidential Growth Plan Created",
            "A 30/60/90-day confidential Growth & Coaching Plan has been opened. Please review and acknowledge inside Growth Plans (PIP).",
            Guid.NewGuid(),
            ct);
        if (!createdByAdmin)
        {
            await NotificationHelper.NotifyAdminsAsync(
                publishEndpoint,
                org,
                actorId,
                cycleId,
                "PipHrCosignRequired",
                $"[Confidential] HR Co-Sign Required: PIP for {employee?.FullName}",
                "Confidential PIP Pending HR Co-Sign",
                $"Manager initiated a 30/60/90-day Growth Plan for {employee?.FullName}. Your HR/Admin co-sign is required before activation.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict<PipPlanDto>("An open PIP already exists or was concurrently created."); }

        return Ok(await ToDtoAsync(plan, ct));
    }

    public async Task<ServiceResult<PipPlanDto>> AcknowledgeAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> roles,
        PipAcknowledgementRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("PIP not found.");
        }

        if (actorId != plan.EmployeeId || !IsParticipant(roles))
        {
            return Forbidden<PipPlanDto>("Only the target employee may digitally acknowledge this PIP.");
        }

        if (plan.Status != PipStatus.PendingApprovals || plan.EmployeeAcknowledgedAtUtc is not null)
        {
            return Conflict<PipPlanDto>("This PIP cannot be acknowledged in its current state.");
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
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("PIP not found.");
        }

        if (!IsHrAdmin(roles) || actorId == plan.EmployeeId || actorId == plan.CreatedById)
        {
            return Forbidden<PipPlanDto>("A separate HR/Admin user must co-sign the PIP.");
        }

        if (plan.Status != PipStatus.PendingApprovals || plan.CosignedAtUtc is not null)
        {
            return Conflict<PipPlanDto>("This PIP cannot be co-signed in its current state.");
        }

        var before = new { plan.CosignedAtUtc, plan.Status };
        plan.CosignedById = actorId;
        plan.CosignedAtUtc = DateTime.UtcNow;
        plan.Version++;
        AddAudit(plan, actorId, "HrCosigned", before, new { plan.CosignedById, plan.CosignedAtUtc, plan.Status });
        ActivateIfReady(plan, actorId);
        return await SavePlanAsync(plan, ct);
    }

    public async Task<ServiceResult<PipMilestoneDto>> UpdateMilestoneAsync(
        Guid cycleId, Guid planId, Guid milestoneId, Guid actorId, IReadOnlyCollection<string> roles,
        UpdatePipMilestoneRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipMilestoneDto>("PIP not found.");
        }

        ServiceResult<PipMilestoneDto>? access = await CheckAccess<PipMilestoneDto>(plan.EmployeeId, actorId, cycleId, roles, ct);
        if (access is not null)
        {
            return access;
        }

        PipMilestone? milestone = await db.PipMilestones.FirstOrDefaultAsync(
            x => x.PipPlanId == planId && x.Id == milestoneId, ct);
        if (milestone is null)
        {
            return NotFound<PipMilestoneDto>("PIP milestone not found.");
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipMilestoneDto>("Milestones can be updated only while the PIP is active.");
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

        if (request.Objective is not null && (!HasManagerOrAdminRole(roles) || !ValidText(request.Objective, 1000)))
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
        catch (DbUpdateConcurrencyException) { return Conflict<PipMilestoneDto>("PIP was concurrently changed."); }
        return Ok(ToDto(milestone));
    }

    public async Task<ServiceResult<PipCheckInDto>> AddCheckInAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> roles,
        CreatePipCheckInRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipCheckInDto>("PIP not found.");
        }

        ServiceResult<PipCheckInDto>? access = await CheckAccess<PipCheckInDto>(plan.EmployeeId, actorId, cycleId, roles, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipCheckInDto>("Check-ins can be added only while the PIP is active.");
        }

        if (!ValidText(request.Note, 4000))
        {
            return Bad<PipCheckInDto>("Check-in note is required and must be at most 4000 characters.");
        }

        if (request.MilestoneId.HasValue && !await db.PipMilestones.AnyAsync(
                x => x.Id == request.MilestoneId.Value && x.PipPlanId == planId, ct))
        {
            return Bad<PipCheckInDto>("Milestone does not belong to this PIP.");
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
        catch (DbUpdateConcurrencyException) { return Conflict<PipCheckInDto>("PIP was concurrently changed."); }
        return Ok(ToDto(checkIn));
    }

    public async Task<ServiceResult<PipPlanDto>> CompleteAsync(
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> roles,
        PipDecisionRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("PIP not found.");
        }

        ServiceResult<PipPlanDto>? access = await CheckManagerOrAdmin<PipPlanDto>(plan.EmployeeId, actorId, cycleId, roles, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status != PipStatus.Active)
        {
            return Conflict<PipPlanDto>("Only an active PIP can be completed.");
        }

        List<PipMilestone> milestones = await db.PipMilestones.Where(x => x.PipPlanId == planId).ToListAsync(ct);
        if (milestones.Count != 3 || milestones.Any(x => x.Status != PipMilestoneStatus.Completed))
        {
            return Conflict<PipPlanDto>("All three milestones must be completed before closing the PIP.");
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
        Guid cycleId, Guid planId, Guid actorId, IReadOnlyCollection<string> roles,
        PipDecisionRequest request, CancellationToken ct)
    {
        PipPlan? plan = await FindPlanAsync(cycleId, planId, ct);
        if (plan is null)
        {
            return NotFound<PipPlanDto>("PIP not found.");
        }

        ServiceResult<PipPlanDto>? access = await CheckManagerOrAdmin<PipPlanDto>(plan.EmployeeId, actorId, cycleId, roles, ct);
        if (access is not null)
        {
            return access;
        }

        if (plan.Status is PipStatus.Completed or PipStatus.Cancelled)
        {
            return Conflict<PipPlanDto>("This PIP is already closed.");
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
                "[Confidential] Your Growth & Coaching Plan (PIP) is now Active",
                "Growth Plan Active",
                "Employee acknowledgement and HR co-sign are complete. Your 30/60/90-day milestone dates are now set.",
                corr,
                ct);
            await NotificationHelper.SendAsync(
                publishEndpoint,
                employee?.L1ManagerEmail,
                employee?.L1ManagerName,
                "PipActivated",
                $"[Confidential] Growth Plan Active for {employee?.FullName}",
                "Team Member Growth Plan Active",
                $"All sign-offs for {employee?.FullName}'s PIP are complete. Coaching check-ins and milestone tracking are now open.",
                corr,
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { return Conflict<PipPlanDto>("PIP was concurrently changed."); }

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
        foreach (PipMilestone milestone in plan.Milestones)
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
        Guid employeeId, Guid actorId, Guid cycleId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (IsHrAdmin(roles))
        {
            return null;
        }

        if (actorId == employeeId)
        {
            return IsParticipant(roles) ? null : Forbidden<T>("Employee role required.");
        }

        if (!HasRole(roles, AppRoles.Manager))
        {
            return Forbidden<T>("Only the target employee, assigned manager, or Admin may access PIP records.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage &&
               (string.Equals(relation.Relationship, "L1", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(relation.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            ? null
            : Forbidden<T>("Only the target employee's assigned L1 or L2 manager may access PIP records.");
    }

    private async Task<ServiceResult<T>?> CheckManagerOrAdmin<T>(
        Guid employeeId, Guid actorId, Guid cycleId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (IsHrAdmin(roles) && actorId != employeeId)
        {
            return null;
        }

        if (!HasRole(roles, AppRoles.Manager) || actorId == employeeId)
        {
            return Forbidden<T>("Assigned L1/L2 manager or Admin role required.");
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage &&
               (string.Equals(relation.Relationship, "L1", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(relation.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            ? null
            : Forbidden<T>("Only the target employee's assigned L1 or L2 manager may perform this action.");
    }

    private static bool ValidText(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= maxLength;
    private static bool HasRole(IReadOnlyCollection<string> roles, string role) =>
        roles.Contains(role, StringComparer.OrdinalIgnoreCase);
    private static bool IsParticipant(IReadOnlyCollection<string> roles) =>
        HasRole(roles, AppRoles.Employee) || HasRole(roles, AppRoles.Manager);
    private static bool HasManagerOrAdminRole(IReadOnlyCollection<string> roles) =>
        HasRole(roles, AppRoles.Manager) || IsHrAdmin(roles);
    private static bool IsHrAdmin(IReadOnlyCollection<string> roles) =>
        HasRole(roles, AppRoles.Admin);
    private static PipMilestoneDto ToDto(PipMilestone item) =>
        new(item.Id, item.DayNumber, item.DueAtUtc, item.Objective, item.Status.ToString(), item.CompletedAtUtc);
    private static PipCheckInDto ToDto(PipCheckIn item) =>
        new(item.Id, item.PipMilestoneId, item.AuthorId, item.Note, item.CreatedAtUtc);
    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Bad<T>(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);
    private static ServiceResult<T> Forbidden<T>(string message) => new(false, StatusCodes.Status403Forbidden, Error: message);
    private static ServiceResult<T> Conflict<T>(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
    private static ServiceResult<T> NotFound<T>(string message) => new(false, StatusCodes.Status404NotFound, Error: message);
}
