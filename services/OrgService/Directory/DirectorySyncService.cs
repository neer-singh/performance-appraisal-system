using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

using OrgService.Data;
using OrgService.Domain;

namespace OrgService.Directory;

public static class DirectorySyncModes
{
    public const string DryRun = "DryRun";
    public const string Apply = "Apply";
}

public static class DirectorySyncStatuses
{
    public const string Running = "Running";
    public const string Previewed = "Previewed";
    public const string Applied = "Applied";
    public const string Blocked = "Blocked";
    public const string Failed = "Failed";
}

public sealed record DirectorySyncChange(string ObjectId, string Email, string FullName, string Action, IReadOnlyList<string> Details);

public sealed record DirectorySyncIssue(string ObjectId, string Email, string Issue);

public sealed record DirectorySyncReport(
    Guid RunId,
    string Mode,
    string Status,
    int Created,
    int Updated,
    int Deactivated,
    int Skipped,
    int MissingManagers,
    IReadOnlyList<DirectorySyncChange> Changes,
    IReadOnlyList<DirectorySyncIssue> Issues,
    string? Error);

/// <summary>
/// Compares the company directory with <c>employees</c> and, in Apply mode, writes the differences.
/// Dry runs never change employee data. Manual records (contractors, demo users) are never touched.
/// </summary>
public sealed class DirectorySyncService(
    OrgDbContext db,
    IDirectoryProvider directory,
    IOptions<DirectorySyncOptions> options,
    ILogger<DirectorySyncService> logger)
{
    internal const string MissingManagerIssue = "Manager is not in the synced directory";
    internal const string NoManagerIssue = "No manager in the directory (top of the hierarchy)";

    public async Task<DirectorySyncReport> RunAsync(string mode, bool allowMissingManagers, Guid? actorId, CancellationToken ct)
    {
        bool apply = string.Equals(mode, DirectorySyncModes.Apply, StringComparison.OrdinalIgnoreCase);
        var run = new DirectorySyncRun
        {
            Id = Guid.NewGuid(),
            StartedAtUtc = DateTime.UtcNow,
            TriggeredById = actorId,
            Mode = apply ? DirectorySyncModes.Apply : DirectorySyncModes.DryRun,
            Status = DirectorySyncStatuses.Running
        };

        SyncPlan plan;
        try
        {
            IReadOnlyList<DirectoryUser> users = await directory.GetUsersAsync(ct);
            List<Employee> employees = await db.Employees.Include(e => e.Department).ToListAsync(ct);
            List<Department> departments = await db.Departments.ToListAsync(ct);
            plan = BuildPlan(users, employees, departments, options.Value);
        }
        catch (Exception ex) when (ex is HttpRequestException or InvalidOperationException or TaskCanceledException)
        {
            logger.LogWarning(ex, "Directory sync could not read the directory.");
            run.Status = DirectorySyncStatuses.Failed;
            run.Error = Truncate(ex.Message, 1000);
            run.FinishedAtUtc = DateTime.UtcNow;
            db.ChangeTracker.Clear();
            db.DirectorySyncRuns.Add(run);
            await db.SaveChangesAsync(ct);
            return ToReport(run, [], []);
        }

        run.Created = plan.Changes.Count(c => c.Action == "Create");
        run.Updated = plan.Changes.Count(c => c.Action == "Update");
        run.Deactivated = plan.Changes.Count(c => c.Action == "Deactivate");
        run.Skipped = plan.Skipped;
        run.MissingManagers = plan.Issues.Count(i => i.Issue == MissingManagerIssue);

        if (!apply)
        {
            run.Status = DirectorySyncStatuses.Previewed;
        }
        else if (run.MissingManagers > 0 && !allowMissingManagers)
        {
            run.Status = DirectorySyncStatuses.Blocked;
            run.Error = "Some managers are missing from the directory. Fix them in Entra or apply with allowMissingManagers.";
        }
        else
        {
            plan.ApplyTo(db, DateTime.UtcNow);
            run.Status = DirectorySyncStatuses.Applied;
        }

        if (!apply || run.Status == DirectorySyncStatuses.Blocked)
        {
            // A preview or blocked run must not write any employee change.
            db.ChangeTracker.Clear();
        }

        run.FinishedAtUtc = DateTime.UtcNow;
        db.DirectorySyncRuns.Add(run);
        await db.SaveChangesAsync(ct);
        logger.LogInformation(
            "Directory sync {Mode} finished with {Status}: {Created} created, {Updated} updated, {Deactivated} deactivated, {Skipped} skipped.",
            run.Mode, run.Status, run.Created, run.Updated, run.Deactivated, run.Skipped);
        return ToReport(run, plan.Changes, plan.Issues);
    }

    internal static SyncPlan BuildPlan(
        IReadOnlyList<DirectoryUser> users,
        IReadOnlyList<Employee> employees,
        IReadOnlyList<Department> departments,
        DirectorySyncOptions settings)
    {
        var plan = new SyncPlan(departments);
        var domains = settings.AllowedEmailDomains
            .Select(d => d.Trim().TrimStart('@').ToLowerInvariant())
            .Where(d => d.Length > 0)
            .ToHashSet();

        // 1. Keep in-scope, enabled people; remember disabled ones for deactivation.
        var inScope = new Dictionary<string, (DirectoryUser User, string Email)>(StringComparer.OrdinalIgnoreCase);
        var disabledIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenEmails = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (DirectoryUser user in users)
        {
            string email = (user.Mail ?? user.UserPrincipalName ?? string.Empty).Trim().ToLowerInvariant();
            int at = email.IndexOf('@');
            if (at <= 0 || !domains.Contains(email[(at + 1)..]))
            {
                plan.Skipped++;
                continue;
            }

            if (!user.AccountEnabled)
            {
                disabledIds.Add(user.ObjectId);
                continue;
            }

            if (!seenEmails.Add(email) || inScope.ContainsKey(user.ObjectId))
            {
                plan.Issues.Add(new DirectorySyncIssue(user.ObjectId, email, "Duplicate email or object ID in the directory; skipped"));
                plan.Skipped++;
                continue;
            }

            inScope[user.ObjectId] = (user, email);
        }

        // 2. Match each person to an existing employee (object ID first, then email for the first link).
        var byObjectId = employees
            .Where(e => !string.IsNullOrEmpty(e.EntraObjectId))
            .ToDictionary(e => e.EntraObjectId!, StringComparer.OrdinalIgnoreCase);
        var byEmail = employees
            .GroupBy(e => e.Email.Trim().ToLowerInvariant())
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        var matched = new Dictionary<string, Employee?>(StringComparer.OrdinalIgnoreCase);
        var idByObjectId = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
        foreach ((string objectId, (DirectoryUser _, string email)) in inScope)
        {
            Employee? existing = byObjectId.GetValueOrDefault(objectId);
            if (existing is null && byEmail.TryGetValue(email, out Employee? byMail))
            {
                if (!string.IsNullOrEmpty(byMail.EntraObjectId))
                {
                    plan.Issues.Add(new DirectorySyncIssue(objectId, email, "Email already linked to a different directory account; skipped"));
                    plan.Skipped++;
                    continue;
                }

                existing = byMail;
            }

            matched[objectId] = existing;
            idByObjectId[objectId] = existing?.Id ?? Guid.NewGuid();
        }

        // 3. Managers and roles.
        var hasReports = matched.Keys
            .Select(id => inScope[id].User.ManagerObjectId)
            .Where(m => m is not null && matched.ContainsKey(m))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var l1ByObjectId = new Dictionary<string, Guid?>(StringComparer.OrdinalIgnoreCase);
        foreach (string objectId in matched.Keys)
        {
            (DirectoryUser user, string email) = inScope[objectId];
            if (user.ManagerObjectId is null)
            {
                plan.Issues.Add(new DirectorySyncIssue(objectId, email, NoManagerIssue));
                l1ByObjectId[objectId] = null;
            }
            else if (matched.ContainsKey(user.ManagerObjectId))
            {
                l1ByObjectId[objectId] = idByObjectId[user.ManagerObjectId];
            }
            else
            {
                plan.Issues.Add(new DirectorySyncIssue(objectId, email, MissingManagerIssue));
                l1ByObjectId[objectId] = matched[objectId]?.L1ManagerId; // keep what we had
            }
        }

        Dictionary<Guid, Guid?> l1ById = l1ByObjectId.ToDictionary(kv => idByObjectId[kv.Key], kv => kv.Value);
        var usedCodes = employees.Select(e => e.EmployeeCode).ToHashSet(StringComparer.OrdinalIgnoreCase);

        // 4. Desired state per person.
        foreach ((string objectId, Employee? existing) in matched)
        {
            (DirectoryUser user, string email) = inScope[objectId];
            Guid? l1 = l1ByObjectId[objectId];
            Guid? l2 = l1 is Guid managerId && l1ById.TryGetValue(managerId, out Guid? managersManager)
                ? managersManager
                : existing?.L2ManagerId;
            string fullName = string.IsNullOrWhiteSpace(user.DisplayName) ? existing?.FullName ?? email : user.DisplayName.Trim();
            string designation = !string.IsNullOrWhiteSpace(user.JobTitle) ? user.JobTitle.Trim() : existing?.Designation ?? "Employee";
            string departmentName = !string.IsNullOrWhiteSpace(user.Department)
                ? user.Department.Trim()
                : existing?.Department?.Name ?? settings.DefaultDepartmentName;

            string code = existing?.EmployeeCode ?? string.Empty;
            string? directoryCode = user.EmployeeId?.Trim();
            if (!string.IsNullOrEmpty(directoryCode) &&
                !string.Equals(directoryCode, code, StringComparison.OrdinalIgnoreCase) &&
                directoryCode.Length <= 32 &&
                !usedCodes.Contains(directoryCode))
            {
                code = directoryCode;
            }

            if (string.IsNullOrEmpty(code))
            {
                string compactId = objectId.Replace("-", string.Empty, StringComparison.Ordinal);
                code = UniqueCode($"ENT-{compactId[..Math.Min(8, compactId.Length)].ToUpperInvariant()}", usedCodes);
            }

            usedCodes.Add(code);
            var desired = new DesiredEmployee(
                idByObjectId[objectId], objectId, code, fullName, email, designation, departmentName, l1, l2,
                existing?.Role ?? (hasReports.Contains(objectId) ? "Manager" : "Employee"));

            if (existing is null)
            {
                plan.Creates.Add(desired);
                plan.Changes.Add(new DirectorySyncChange(objectId, email, fullName, "Create", [$"Role {desired.Role}", $"Department {departmentName}"]));
                continue;
            }

            List<string> details = Differences(existing, desired);
            plan.Updates.Add((existing, desired));
            if (details.Count > 0)
            {
                plan.Changes.Add(new DirectorySyncChange(objectId, email, fullName, "Update", details));
            }
        }

        // 5. Leavers: synced records that are disabled or gone from the directory.
        foreach (Employee employee in employees.Where(e =>
                     e.IsActive &&
                     e.DirectorySource == DirectorySources.Entra &&
                     !string.IsNullOrEmpty(e.EntraObjectId) &&
                     !matched.ContainsKey(e.EntraObjectId!)))
        {
            plan.Deactivations.Add(employee);
            string reason = disabledIds.Contains(employee.EntraObjectId!) ? "Account disabled in the directory" : "No longer in the directory";
            plan.Changes.Add(new DirectorySyncChange(employee.EntraObjectId!, employee.Email, employee.FullName, "Deactivate", [reason]));
        }

        return plan;
    }

    private static List<string> Differences(Employee existing, DesiredEmployee desired)
    {
        var details = new List<string>();
        void Compare(string field, string? before, string? after)
        {
            if (!string.Equals(before ?? string.Empty, after ?? string.Empty, StringComparison.Ordinal))
            {
                details.Add($"{field}: {before} → {after}");
            }
        }

        Compare("Name", existing.FullName, desired.FullName);
        Compare("Email", existing.Email, desired.Email);
        Compare("Employee code", existing.EmployeeCode, desired.EmployeeCode);
        Compare("Designation", existing.Designation, desired.Designation);
        Compare("Department", existing.Department?.Name, desired.DepartmentName);
        if (existing.L1ManagerId != desired.L1ManagerId)
        {
            details.Add("L1 manager changed");
        }

        if (existing.L2ManagerId != desired.L2ManagerId)
        {
            details.Add("L2 manager changed");
        }

        if (!existing.IsActive)
        {
            details.Add("Reactivated");
        }

        if (string.IsNullOrEmpty(existing.EntraObjectId))
        {
            details.Add("Linked to directory account");
        }

        return details;
    }

    private static string UniqueCode(string baseCode, HashSet<string> used)
    {
        string code = baseCode;
        for (int i = 2; used.Contains(code); i++)
        {
            code = $"{baseCode}-{i}";
        }

        return code;
    }

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];

    private static DirectorySyncReport ToReport(DirectorySyncRun run, IReadOnlyList<DirectorySyncChange> changes, IReadOnlyList<DirectorySyncIssue> issues) =>
        new(run.Id, run.Mode, run.Status, run.Created, run.Updated, run.Deactivated, run.Skipped, run.MissingManagers, changes, issues, run.Error);

    internal sealed record DesiredEmployee(
        Guid Id,
        string ObjectId,
        string EmployeeCode,
        string FullName,
        string Email,
        string Designation,
        string DepartmentName,
        Guid? L1ManagerId,
        Guid? L2ManagerId,
        string Role);

    internal sealed class SyncPlan(IReadOnlyList<Department> departments)
    {
        public List<DirectorySyncChange> Changes { get; } = [];
        public List<DirectorySyncIssue> Issues { get; } = [];
        public List<DesiredEmployee> Creates { get; } = [];
        public List<(Employee Existing, DesiredEmployee Desired)> Updates { get; } = [];
        public List<Employee> Deactivations { get; } = [];
        public int Skipped { get; set; }

        public void ApplyTo(OrgDbContext db, DateTime now)
        {
            var departmentsByName = departments.ToDictionary(d => d.Name.Trim(), StringComparer.OrdinalIgnoreCase);
            var usedDepartmentCodes = departments.Select(d => d.Code).ToHashSet(StringComparer.OrdinalIgnoreCase);
            Guid DepartmentId(string name)
            {
                if (departmentsByName.TryGetValue(name, out Department? found))
                {
                    return found.Id;
                }

                string letters = new string(name.Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
                string code = UniqueCode(letters.Length == 0 ? "DEPT" : letters[..Math.Min(letters.Length, 24)], usedDepartmentCodes);
                usedDepartmentCodes.Add(code);
                var department = new Department { Id = Guid.NewGuid(), Name = name, Code = code, CreatedAtUtc = now };
                db.Departments.Add(department);
                departmentsByName[name] = department;
                return department.Id;
            }

            foreach (DesiredEmployee desired in Creates)
            {
                db.Employees.Add(new Employee
                {
                    Id = desired.Id,
                    EmployeeCode = desired.EmployeeCode,
                    FullName = desired.FullName,
                    Email = desired.Email,
                    Designation = desired.Designation,
                    DepartmentId = DepartmentId(desired.DepartmentName),
                    L1ManagerId = desired.L1ManagerId,
                    L2ManagerId = desired.L2ManagerId,
                    Role = desired.Role,
                    IsActive = true,
                    JoinedAtUtc = now,
                    EntraObjectId = desired.ObjectId,
                    DirectorySource = DirectorySources.Entra,
                    LastSyncedAtUtc = now
                });
            }

            foreach ((Employee existing, DesiredEmployee desired) in Updates)
            {
                existing.EmployeeCode = desired.EmployeeCode;
                existing.FullName = desired.FullName;
                existing.Email = desired.Email;
                existing.Designation = desired.Designation;
                existing.DepartmentId = DepartmentId(desired.DepartmentName);
                existing.L1ManagerId = desired.L1ManagerId;
                existing.L2ManagerId = desired.L2ManagerId;
                existing.IsActive = true;
                existing.EntraObjectId = desired.ObjectId;
                existing.DirectorySource = DirectorySources.Entra;
                existing.LastSyncedAtUtc = now;
            }

            foreach (Employee leaver in Deactivations)
            {
                leaver.IsActive = false;
                leaver.LastSyncedAtUtc = now;
            }
        }
    }
}
