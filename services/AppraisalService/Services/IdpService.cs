using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

/// <summary>The Individual Development Plan: the employee writes and signs it, then the manager signs it off.</summary>
public sealed class IdpService(AppraisalDbContext db, IOrgClient orgClient, IPublishEndpoint publishEndpoint)
{
    private const int MaxLength = 4000;

    public async Task<ServiceResult<IdpDto>> GetAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        ServiceResult<IdpDto>? denied = await CheckAccessAsync(cycleId, employeeId, actorId, permissions, ct);
        if (denied is not null)
        {
            return denied;
        }

        IdpPlan? plan = await db.IdpPlans.AsNoTracking().FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        return Ok(ToDto(plan, cycleId, employeeId));
    }

    public async Task<ServiceResult<IdpDto>> SaveAsync(
        Guid cycleId, Guid actorId, string actorRole, string correlationId, SaveIdpRequest request, CancellationToken ct)
    {
        string?[] values =
        [
            request.ShortTermGoals, request.LongTermGoals, request.Strengths, request.AreasForImprovement,
            request.DevelopmentActivities, request.SupportNeeded, request.ProgressTracking
        ];
        if (values.Any(v => (v?.Length ?? 0) > MaxLength))
        {
            return Bad("Each section can have at most 4000 characters.");
        }

        IdpPlan? plan = await db.IdpPlans.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == actorId, ct);
        if (plan?.EmployeeSignedAtUtc is not null)
        {
            return Conflict("You have signed this plan, so it can no longer be changed.");
        }

        bool isNew = plan is null;
        plan ??= new IdpPlan { Id = Guid.NewGuid(), CycleId = cycleId, EmployeeId = actorId };
        plan.ShortTermGoals = request.ShortTermGoals?.Trim() ?? string.Empty;
        plan.LongTermGoals = request.LongTermGoals?.Trim() ?? string.Empty;
        plan.Strengths = request.Strengths?.Trim() ?? string.Empty;
        plan.AreasForImprovement = request.AreasForImprovement?.Trim() ?? string.Empty;
        plan.DevelopmentActivities = request.DevelopmentActivities?.Trim() ?? string.Empty;
        plan.SupportNeeded = request.SupportNeeded?.Trim() ?? string.Empty;
        plan.ProgressTracking = request.ProgressTracking?.Trim() ?? string.Empty;
        plan.UpdatedAtUtc = DateTime.UtcNow;
        if (isNew)
        {
            db.IdpPlans.Add(plan);
        }

        AddAudit(actorId, actorRole, "IdpSaved", plan, cycleId, correlationId);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(plan, cycleId, actorId));
    }

    /// <summary>The employee signs their own plan; the manager (or an admin) then signs it off.</summary>
    public async Task<ServiceResult<IdpDto>> SignAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, string actorRole,
        string correlationId, SignIdpRequest request, CancellationToken ct)
    {
        ServiceResult<IdpDto>? denied = await CheckAccessAsync(cycleId, employeeId, actorId, permissions, ct);
        if (denied is not null)
        {
            return denied;
        }

        string note = request.Note?.Trim() ?? string.Empty;
        if (note.Length > 2000)
        {
            return Bad("The note can have at most 2000 characters.");
        }

        IdpPlan? plan = await db.IdpPlans.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (plan is null)
        {
            return Conflict("The employee has not written a plan yet.");
        }

        bool employeeSigns = employeeId == actorId;
        if (employeeSigns)
        {
            if (plan.EmployeeSignedAtUtc is not null)
            {
                return Conflict("You have already signed this plan.");
            }

            if (string.IsNullOrWhiteSpace(plan.ShortTermGoals) && string.IsNullOrWhiteSpace(plan.LongTermGoals))
            {
                return Conflict("Write at least one career goal before you sign.");
            }

            plan.EmployeeSignedAtUtc = DateTime.UtcNow;
            plan.ReturnReason = null;
            plan.ReturnedByName = null;
        }
        else
        {
            if (plan.EmployeeSignedAtUtc is null)
            {
                return Conflict("The employee has not signed the plan yet.");
            }

            if (plan.ManagerSignedAtUtc is not null)
            {
                return Conflict("This plan is already signed off.");
            }

            plan.ManagerSignedAtUtc = DateTime.UtcNow;
            plan.ManagerSignedById = actorId;
            plan.ManagerNote = note.Length == 0 ? null : note;
        }

        plan.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, actorRole, employeeSigns ? "IdpSignedByEmployee" : "IdpSignedByManager", plan, cycleId, correlationId);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(plan, cycleId, employeeId));
    }

    /// <summary>The manager (or an admin) returns a signed plan with a reason; the employee edits and signs again.</summary>
    public async Task<ServiceResult<IdpDto>> SendBackAsync(
        Guid cycleId, Guid employeeId, Guid actorId, string actorName, IReadOnlyCollection<string> permissions,
        string actorRole, string correlationId, ReturnIdpRequest request, CancellationToken ct)
    {
        ServiceResult<IdpDto>? denied = await CheckAccessAsync(cycleId, employeeId, actorId, permissions, ct);
        if (denied is not null)
        {
            return denied;
        }

        if (employeeId == actorId)
        {
            return new ServiceResult<IdpDto>(false, StatusCodes.Status403Forbidden, Error: "You cannot send back your own plan.");
        }

        string reason = request.Reason?.Trim() ?? string.Empty;
        if (reason.Length is 0 or > 1000)
        {
            return Bad("Say what has to change (up to 1000 characters).");
        }

        IdpPlan? plan = await db.IdpPlans.FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (plan?.EmployeeSignedAtUtc is null || plan.ManagerSignedAtUtc is not null)
        {
            return Conflict("Only a signed plan that is waiting for sign-off can be sent back.");
        }

        plan.EmployeeSignedAtUtc = null;
        plan.ReturnReason = reason;
        plan.ReturnedByName = actorName;
        plan.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, actorRole, "IdpSentBack", plan, cycleId, correlationId);
        OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
        await NotificationHelper.SendAsync(
            publishEndpoint,
            employee?.Email,
            employee?.FullName,
            "IdpSentBack",
            "Your development plan was sent back",
            "Development plan sent back",
            $"Please update your development plan and sign it again. Reason: {reason}",
            Guid.NewGuid(),
            ct);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(plan, cycleId, employeeId));
    }

    private async Task<ServiceResult<IdpDto>?> CheckAccessAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> permissions, CancellationToken ct)
    {
        if (employeeId == actorId || Perm.Has(permissions, "people.read.all"))
        {
            return null;
        }

        if (!Perm.Has(permissions, "reviews.manage"))
        {
            return new ServiceResult<IdpDto>(false, StatusCodes.Status403Forbidden, Error: "Access denied.");
        }

        CanManageDto access = await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct);
        return access.CanManage ? null : new ServiceResult<IdpDto>(false, StatusCodes.Status403Forbidden, Error: "Access denied.");
    }

    private void AddAudit(Guid actorId, string role, string action, IdpPlan plan, Guid cycleId, string correlationId) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = role,
            Action = action,
            EntityType = nameof(IdpPlan),
            EntityId = plan.Id,
            CycleId = cycleId,
            EmployeeId = plan.EmployeeId,
            AfterJson = JsonSerializer.Serialize(new { Employee = plan.EmployeeSignedAtUtc, Manager = plan.ManagerSignedAtUtc }),
            CorrelationId = correlationId
        });

    private static IdpDto ToDto(IdpPlan? p, Guid cycleId, Guid employeeId) => p is null
        ? new IdpDto(cycleId, employeeId, "", "", "", "", "", "", "", null, null, null, null)
        : new IdpDto(p.CycleId, p.EmployeeId, p.ShortTermGoals, p.LongTermGoals, p.Strengths, p.AreasForImprovement,
            p.DevelopmentActivities, p.SupportNeeded, p.ProgressTracking, p.ManagerNote, p.EmployeeSignedAtUtc,
            p.ManagerSignedAtUtc, p.UpdatedAtUtc, p.ReturnReason, p.ReturnedByName);

    private static ServiceResult<IdpDto> Ok(IdpDto data) => new(true, StatusCodes.Status200OK, data);

    private static ServiceResult<IdpDto> Bad(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);

    private static ServiceResult<IdpDto> Conflict(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
}
