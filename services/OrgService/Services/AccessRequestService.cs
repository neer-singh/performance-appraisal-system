using System.ComponentModel.DataAnnotations;

using Contracts.Security;

using Microsoft.EntityFrameworkCore;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;

namespace OrgService.Services;

public sealed class AccessRequestService(OrgDbContext db)
{
    public async Task<MyAccessStatusDto> GetMyStatusAsync(
        Guid? actorId,
        string? rawEmail,
        string? rawName,
        CancellationToken ct)
    {
        string normalizedEmail = NormalizeEmail(rawEmail);
        Employee? employee = null;

        if (actorId.HasValue && actorId.Value != Guid.Empty)
        {
            employee = await db.Employees
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.Id == actorId.Value && e.IsActive, ct);
        }

        if (employee is null && !string.IsNullOrWhiteSpace(normalizedEmail))
        {
            employee = await db.Employees
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.IsActive && e.Email.Equals(normalizedEmail, StringComparison.CurrentCultureIgnoreCase), ct);
        }

        string effectiveEmail = employee?.Email ?? normalizedEmail;
        string effectiveName = employee?.FullName ?? ResolveDisplayName(rawName, effectiveEmail);

        List<AccessRequest> requests = string.IsNullOrWhiteSpace(effectiveEmail)
            ? []
            : await db.AccessRequests
                .AsNoTracking()
                .Where(r => r.Email.Equals(effectiveEmail, StringComparison.CurrentCultureIgnoreCase))
                .OrderByDescending(r => r.SubmittedAtUtc)
                .ToListAsync(ct);

        Dictionary<Guid, string> reviewerNames = await LoadReviewerNamesAsync(requests, ct);

        return new MyAccessStatusDto(
            employee is not null,
            effectiveEmail,
            effectiveName,
            employee?.Role,
            [.. requests.Select(r => ToDto(r, reviewerNames))]);
    }

    public async Task<(IResult? Error, AccessRequestDto? Created)> SubmitAsync(
        string? rawEmail,
        string? rawName,
        CreateAccessRequest request,
        CancellationToken ct)
    {
        string normalizedEmail = NormalizeEmail(rawEmail);
        if (!IsValidEmail(normalizedEmail))
        {
            return (Results.BadRequest(new { error = "A valid authenticated email address is required." }), null);
        }

        if (await db.Employees.AnyAsync(e => e.IsActive && e.Email.Equals(normalizedEmail, StringComparison.CurrentCultureIgnoreCase), ct))
        {
            return (Results.Conflict(new { error = "Your account already has active workspace access." }), null);
        }

        if (await db.AccessRequests.AnyAsync(r => r.Email.Equals(normalizedEmail, StringComparison.CurrentCultureIgnoreCase) && r.Status == "Pending", ct))
        {
            return (Results.Conflict(new { error = "An access request is already pending administrator review." }), null);
        }

        var entity = new AccessRequest
        {
            Id = Guid.NewGuid(),
            Email = normalizedEmail,
            FullName = ResolveDisplayName(rawName, normalizedEmail),
            RequestedRole = request.RequestedRole,
            Reason = request.Reason.Trim(),
            Status = "Pending",
            SubmittedAtUtc = DateTime.UtcNow
        };

        db.AccessRequests.Add(entity);
        await db.SaveChangesAsync(ct);

        return (null, ToDto(entity, new Dictionary<Guid, string>()));
    }

    public async Task<List<AccessRequestDto>> ListAllForAdminAsync(CancellationToken ct)
    {
        List<AccessRequest> requests = await db.AccessRequests
            .AsNoTracking()
            .OrderBy(r => r.Status == "Pending" ? 0 : 1)
            .ThenByDescending(r => r.SubmittedAtUtc)
            .ToListAsync(ct);

        Dictionary<Guid, string> reviewerNames = await LoadReviewerNamesAsync(requests, ct);
        return [.. requests.Select(r => ToDto(r, reviewerNames))];
    }

    public async Task<(IResult? Error, AccessRequestDto? Reviewed)> ReviewAsync(
        Guid requestId,
        Guid reviewerId,
        ReviewAccessRequest request,
        CancellationToken ct)
    {
        AccessRequest? accessRequest = await db.AccessRequests
            .FirstOrDefaultAsync(r => r.Id == requestId, ct);
        if (accessRequest is null)
        {
            return (Results.NotFound(), null);
        }

        if (!string.Equals(accessRequest.Status, "Pending", StringComparison.OrdinalIgnoreCase))
        {
            return (Results.Conflict(new { error = "This access request has already been reviewed." }), null);
        }

        if (string.Equals(request.Decision, "Denied", StringComparison.OrdinalIgnoreCase))
        {
            accessRequest.Status = "Denied";
            accessRequest.ReviewedAtUtc = DateTime.UtcNow;
            accessRequest.ReviewerId = reviewerId;
            accessRequest.DecisionNote = string.IsNullOrWhiteSpace(request.DecisionNote)
                ? null
                : request.DecisionNote.Trim();
            await db.SaveChangesAsync(ct);

            Dictionary<Guid, string> denyLookup = await LoadReviewerNamesAsync([accessRequest], ct);
            return (null, ToDto(accessRequest, denyLookup));
        }

        if (!request.DepartmentId.HasValue)
        {
            return (Results.BadRequest(new { error = "Department is required when approving an access request." }), null);
        }

        Department? dept = await db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId.Value, ct);
        if (dept is null)
        {
            return (Results.BadRequest(new { error = "Invalid department." }), null);
        }

        string designation = request.Designation?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(designation))
        {
            return (Results.BadRequest(new { error = "Designation is required when approving an access request." }), null);
        }

        string assignedRole = request.AssignedRole!;
        Guid? l2ManagerId = null;
        if (request.L1ManagerId.HasValue)
        {
            Employee? l1 = await db.Employees.FirstOrDefaultAsync(
                e => e.Id == request.L1ManagerId.Value && e.IsActive,
                ct);
            if (l1 is null)
            {
                return (Results.BadRequest(new { error = "Selected manager not found." }), null);
            }

            if (string.Equals(l1.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
            {
                return (Results.BadRequest(new { error = "An Employee cannot be assigned as a Manager." }), null);
            }

            l2ManagerId = l1.L1ManagerId;
        }
        else if (string.Equals(assignedRole, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
        {
            return (Results.BadRequest(new { error = "Every Employee must have an assigned Manager." }), null);
        }

        string normalizedEmail = NormalizeEmail(accessRequest.Email);
        Employee? existingEmployee = await db.Employees
            .FirstOrDefaultAsync(e => e.Email.Equals(normalizedEmail, StringComparison.CurrentCultureIgnoreCase), ct);
        if (existingEmployee is not null && existingEmployee.IsActive)
        {
            return (Results.Conflict(new { error = "An active employee with this email already exists." }), null);
        }

        string employeeCode = string.IsNullOrWhiteSpace(request.EmployeeCode)
            ? await GenerateNextEmployeeCodeAsync(ct)
            : request.EmployeeCode.Trim().ToUpperInvariant();

        if (await db.Employees.AnyAsync(
                e => e.EmployeeCode.Equals(employeeCode, StringComparison.CurrentCultureIgnoreCase) && (existingEmployee == null || e.Id != existingEmployee.Id),
                ct))
        {
            return (Results.Conflict(new { error = "Employee code is already in use." }), null);
        }

        Employee employee;
        if (existingEmployee is not null)
        {
            existingEmployee.EmployeeCode = employeeCode;
            existingEmployee.FullName = accessRequest.FullName;
            existingEmployee.Designation = designation;
            existingEmployee.DepartmentId = dept.Id;
            existingEmployee.L1ManagerId = request.L1ManagerId;
            existingEmployee.L2ManagerId = l2ManagerId;
            existingEmployee.Role = assignedRole;
            existingEmployee.IsActive = true;
            employee = existingEmployee;
        }
        else
        {
            employee = new Employee
            {
                Id = Guid.NewGuid(),
                EmployeeCode = employeeCode,
                FullName = accessRequest.FullName,
                Email = normalizedEmail,
                Designation = designation,
                DepartmentId = dept.Id,
                L1ManagerId = request.L1ManagerId,
                L2ManagerId = l2ManagerId,
                Role = assignedRole,
                IsActive = true
            };
            db.Employees.Add(employee);
        }

        List<Guid> activeCycleIds = await db.AppraisalCycles
            .Where(c => c.Status == CycleStatus.Active)
            .Select(c => c.Id)
            .ToListAsync(ct);

        if (activeCycleIds.Count > 0)
        {
            var existingSnapshotCycles = (await db.CycleEmployeeSnapshots
                .Where(s => s.EmployeeId == employee.Id && activeCycleIds.Contains(s.CycleId))
                .Select(s => s.CycleId)
                .ToListAsync(ct))
                .ToHashSet();

            foreach (Guid cycleId in activeCycleIds)
            {
                if (existingSnapshotCycles.Contains(cycleId))
                {
                    continue;
                }

                db.CycleEmployeeSnapshots.Add(new CycleEmployeeSnapshot
                {
                    Id = Guid.NewGuid(),
                    CycleId = cycleId,
                    EmployeeId = employee.Id,
                    DepartmentId = dept.Id,
                    DepartmentName = dept.Name,
                    L1ManagerId = employee.L1ManagerId,
                    L2ManagerId = employee.L2ManagerId,
                    Designation = employee.Designation,
                    SnapshotAtUtc = DateTime.UtcNow
                });
            }
        }

        accessRequest.Status = "Approved";
        accessRequest.ReviewedAtUtc = DateTime.UtcNow;
        accessRequest.ReviewerId = reviewerId;
        accessRequest.AssignedRole = assignedRole;
        accessRequest.DecisionNote = string.IsNullOrWhiteSpace(request.DecisionNote)
            ? null
            : request.DecisionNote.Trim();

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when
            (ex.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation })
        {
            return (Results.Conflict(new { error = "Employee code or email address is already in use." }), null);
        }

        Dictionary<Guid, string> approveLookup = await LoadReviewerNamesAsync([accessRequest], ct);
        return (null, ToDto(accessRequest, approveLookup));
    }

    public static string NormalizeEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? string.Empty : email.Trim().ToLowerInvariant();

    public static bool IsValidEmail(string email) =>
        !string.IsNullOrWhiteSpace(email) &&
        email.Length <= 254 &&
        new EmailAddressAttribute().IsValid(email);

    private static string ResolveDisplayName(string? rawName, string email)
    {
        if (!string.IsNullOrWhiteSpace(rawName))
        {
            string trimmed = rawName.Trim();
            return trimmed.Length > 150 ? trimmed[..150] : trimmed;
        }

        int atIndex = email.IndexOf('@');
        string fallback = atIndex > 0 ? email[..atIndex] : email;
        return string.IsNullOrWhiteSpace(fallback) ? "Pending User" : fallback;
    }

    private async Task<string> GenerateNextEmployeeCodeAsync(CancellationToken ct)
    {
        List<string> codes = await db.Employees
            .AsNoTracking()
            .Select(e => e.EmployeeCode)
            .ToListAsync(ct);

        int maxNumber = 0;
        foreach (string code in codes)
        {
            if (code.StartsWith("EMP-", StringComparison.OrdinalIgnoreCase) &&
                int.TryParse(code[4..], out int parsed) &&
                parsed > maxNumber)
            {
                maxNumber = parsed;
            }
        }

        string candidate;
        do
        {
            maxNumber++;
            candidate = $"EMP-{maxNumber:D3}";
        }
        while (codes.Any(c => string.Equals(c, candidate, StringComparison.OrdinalIgnoreCase)));

        return candidate;
    }

    private async Task<Dictionary<Guid, string>> LoadReviewerNamesAsync(
        IEnumerable<AccessRequest> requests,
        CancellationToken ct)
    {
        var reviewerIds = requests
            .Where(r => r.ReviewerId.HasValue)
            .Select(r => r.ReviewerId!.Value)
            .Distinct()
            .ToList();

        if (reviewerIds.Count == 0)
        {
            return [];
        }

        return await db.Employees
            .AsNoTracking()
            .Where(e => reviewerIds.Contains(e.Id))
            .ToDictionaryAsync(e => e.Id, e => e.FullName, ct);
    }

    private static AccessRequestDto ToDto(AccessRequest r, IReadOnlyDictionary<Guid, string> reviewerNames) =>
        new(
            r.Id,
            r.Email,
            r.FullName,
            r.RequestedRole,
            r.Reason,
            r.Status,
            r.SubmittedAtUtc,
            r.ReviewedAtUtc,
            r.ReviewerId,
            r.ReviewerId.HasValue && reviewerNames.TryGetValue(r.ReviewerId.Value, out string? name) ? name : null,
            r.AssignedRole,
            r.DecisionNote);
}
