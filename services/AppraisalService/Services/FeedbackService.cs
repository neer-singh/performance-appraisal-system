using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

/// <summary>
/// 360° feedback raised by the employee's manager chain (L1/L2) or Admin. Only they see the results;
/// the employee sees nothing, and a provider sees only what was asked of them.
/// </summary>
public class FeedbackService(AppraisalDbContext db, IOrgClient org, IPublishEndpoint publishEndpoint)
{
    public const int MaxProvidersPerEmployee = 20;

    public async Task<ServiceResult<List<FeedbackResultDto>>> RequestAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles,
        CreateFeedbackRequest request, CancellationToken ct)
    {
        if (!await CanManageFeedback(cycleId, employeeId, actorId, roles, ct))
        {
            return Fail<List<FeedbackResultDto>>(403, "Only the employee's L1 or L2 manager, or Admin, can request feedback.");
        }

        List<Guid> providerIds = request.ProviderIds?.Distinct().ToList() ?? [];
        string? note = request.Note?.Trim();
        if (providerIds.Count == 0 || providerIds.Contains(employeeId) || (note?.Length ?? 0) > 1000)
        {
            return Fail<List<FeedbackResultDto>>(400, "Choose at least one provider other than the employee. Notes are limited to 1000 characters.");
        }

        List<Guid> existing = await db.FeedbackRequests
            .Where(x => x.CycleId == cycleId && x.EmployeeId == employeeId)
            .Select(x => x.ProviderId).ToListAsync(ct);
        if (providerIds.Any(existing.Contains))
        {
            return Fail<List<FeedbackResultDto>>(409, "Feedback has already been requested from one of these people.");
        }

        if (existing.Count + providerIds.Count > MaxProvidersPerEmployee)
        {
            return Fail<List<FeedbackResultDto>>(400, $"At most {MaxProvidersPerEmployee} providers per employee per cycle.");
        }

        OrgUserDto? employee = await org.GetUserAsync(employeeId, ct);
        if (employee is null || await org.GetCycleAsync(cycleId, ct) is null)
        {
            return Fail<List<FeedbackResultDto>>(404, "Cycle or employee not found.");
        }

        var providers = new List<OrgUserDto>();
        foreach (Guid providerId in providerIds)
        {
            OrgUserDto? provider = await org.GetUserAsync(providerId, ct);
            if (provider is null)
            {
                return Fail<List<FeedbackResultDto>>(400, "Every provider must be an active colleague.");
            }

            providers.Add(provider);
        }

        foreach (OrgUserDto provider in providers)
        {
            var row = new FeedbackRequest
            {
                Id = Guid.NewGuid(),
                CycleId = cycleId,
                EmployeeId = employeeId,
                ProviderId = provider.Id,
                RequestedById = actorId,
                Note = note
            };
            db.FeedbackRequests.Add(row);
            Audit(actorId, roles, "FeedbackRequested", row);
            // Publish before saving: with the bus outbox the event commits atomically with this change.
            await NotificationHelper.SendAsync(
                publishEndpoint,
                provider.Email,
                provider.FullName,
                "FeedbackRequested",
                $"[360° Feedback] Your feedback is requested on {employee.FullName}",
                "Feedback Requested",
                $"Please share your feedback on {employee.FullName} under 360° Feedback.",
                Guid.NewGuid(),
                ct);
        }

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Fail<List<FeedbackResultDto>>(409, "Feedback was already requested."); }

        return await ResultsAsync(cycleId, employeeId, actorId, roles, ct);
    }

    public async Task<ServiceResult<List<FeedbackResultDto>>> ResultsAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        if (!await CanManageFeedback(cycleId, employeeId, actorId, roles, ct))
        {
            return Fail<List<FeedbackResultDto>>(403, "Only the employee's L1 or L2 manager, or Admin, can see this feedback.");
        }

        List<FeedbackRequest> rows = await db.FeedbackRequests
            .Where(x => x.CycleId == cycleId && x.EmployeeId == employeeId)
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        Dictionary<Guid, string> names = await NamesAsync(rows.SelectMany(x => new[] { x.ProviderId, x.RequestedById }), ct);
        return Ok(rows.Select(x => new FeedbackResultDto(x.Id, x.ProviderId, names[x.ProviderId], names[x.RequestedById],
            x.Note, x.Score, x.Comment, x.SubmittedAtUtc)).ToList());
    }

    /// <summary>Who the actor has asked about, and how many have answered.</summary>
    public async Task<ServiceResult<List<FeedbackSentDto>>> SentAsync(Guid cycleId, Guid actorId, CancellationToken ct)
    {
        List<FeedbackRequest> rows = await db.FeedbackRequests
            .Where(x => x.CycleId == cycleId && x.RequestedById == actorId)
            .ToListAsync(ct);
        Dictionary<Guid, string> names = await NamesAsync(rows.Select(x => x.EmployeeId), ct);
        return Ok(rows.GroupBy(x => x.EmployeeId)
            .Select(g => new FeedbackSentDto(g.Key, names[g.Key], g.Count(), g.Count(x => x.SubmittedAtUtc != null)))
            .OrderBy(x => x.EmployeeName).ToList());
    }

    public async Task<ServiceResult<List<FeedbackTaskDto>>> MyTasksAsync(Guid cycleId, Guid actorId, CancellationToken ct)
    {
        List<FeedbackRequest> rows = await db.FeedbackRequests
            .Where(x => x.CycleId == cycleId && x.ProviderId == actorId)
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        Dictionary<Guid, string> names = await NamesAsync(rows.Select(x => x.EmployeeId), ct);
        return Ok(rows.Select(x => new FeedbackTaskDto(x.Id, names[x.EmployeeId], x.Note, x.SubmittedAtUtc)).ToList());
    }

    public async Task<ServiceResult<FeedbackTaskDto>> SubmitAsync(
        Guid cycleId, Guid requestId, Guid actorId, IReadOnlyCollection<string> roles,
        SubmitFeedbackRequest request, CancellationToken ct)
    {
        string comment = request.Comment?.Trim() ?? string.Empty;
        if (request.Score is < 1 or > 5 || comment.Length is 0 or > 2000)
        {
            return Fail<FeedbackTaskDto>(400, "Score must be 1-5 and the comment 1-2000 characters.");
        }

        FeedbackRequest? row = await db.FeedbackRequests.FirstOrDefaultAsync(
            x => x.Id == requestId && x.CycleId == cycleId && x.ProviderId == actorId, ct);
        if (row is null)
        {
            return Fail<FeedbackTaskDto>(404, "Feedback request not found.");
        }

        if (row.SubmittedAtUtc is not null)
        {
            return Fail<FeedbackTaskDto>(409, "Feedback has already been submitted.");
        }

        row.Score = request.Score;
        row.Comment = comment;
        row.SubmittedAtUtc = DateTime.UtcNow;
        Audit(actorId, roles, "FeedbackSubmitted", row);
        await db.SaveChangesAsync(ct);

        Dictionary<Guid, string> names = await NamesAsync([row.EmployeeId], ct);
        return Ok(new FeedbackTaskDto(row.Id, names[row.EmployeeId], row.Note, row.SubmittedAtUtc));
    }

    private async Task<bool> CanManageFeedback(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        // Nobody reads or raises feedback about themselves, Admin included.
        if (actorId == employeeId)
        {
            return false;
        }

        if (roles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase))
        {
            return true;
        }

        CanManageDto relation = await org.CanManageAsync(actorId, employeeId, cycleId, ct);
        return relation.CanManage && relation.Relationship is "L1" or "L2";
    }

    private async Task<Dictionary<Guid, string>> NamesAsync(IEnumerable<Guid> ids, CancellationToken ct)
    {
        var names = new Dictionary<Guid, string>();
        foreach (Guid id in ids.Distinct())
        {
            names[id] = (await org.GetUserAsync(id, ct))?.FullName ?? "Former colleague";
        }

        return names;
    }

    private void Audit(Guid actorId, IReadOnlyCollection<string> roles, string action, FeedbackRequest row) =>
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = roles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase)
                ? AppRoles.Admin : roles.FirstOrDefault() ?? string.Empty,
            Action = action,
            EntityType = nameof(FeedbackRequest),
            EntityId = row.Id,
            CycleId = row.CycleId,
            EmployeeId = row.EmployeeId,
            CorrelationId = Guid.NewGuid().ToString(),
            CreatedAtUtc = DateTime.UtcNow
        });

    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Fail<T>(int status, string message) => new(false, status, Error: message);
}
