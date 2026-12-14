using Contracts.Security;

using Microsoft.EntityFrameworkCore;

using OrgService.Domain;

namespace OrgService.Data;

public static class OrgSeedData
{
    public static readonly Guid DeptOpsId = Guid.Parse("11111111-1111-1111-1111-111111111101");
    public static readonly Guid DeptEngId = Guid.Parse("11111111-1111-1111-1111-111111111102");
    public static readonly Guid DeptProductId = Guid.Parse("11111111-1111-1111-1111-111111111103");

    // Demo roster: 2 Admins, 3 Managers, 2 Employees.
    // Prangya -> Shrikanth Rao -> Swopna Rani -> Rakesh Mandal; Prangya -> Karunesh Mishra -> Reshma Shaikh.
    public static readonly Guid AdminPrangyaId = Guid.Parse("22222222-2222-2222-2222-222222222201");
    public static readonly Guid MgrShrikanthId = Guid.Parse("22222222-2222-2222-2222-222222222202");
    public static readonly Guid MgrSwopnaId = Guid.Parse("22222222-2222-2222-2222-222222222203");
    public static readonly Guid EmpRakeshId = Guid.Parse("22222222-2222-2222-2222-222222222204");
    public static readonly Guid EmpReshmaId = Guid.Parse("22222222-2222-2222-2222-222222222205");
    public static readonly Guid AdminNirajId = Guid.Parse("22222222-2222-2222-2222-222222222206");
    public static readonly Guid MgrKaruneshId = Guid.Parse("22222222-2222-2222-2222-222222222207");

    public static readonly Guid ActiveCycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");

    public static async Task SeedAsync(
        OrgDbContext db,
        CancellationToken ct = default,
        string? adminEmail = null,
        string? adminName = null)
    {
        if (await db.Departments.AnyAsync(ct))
        {
            await SyncRosterAsync(db, ct);
            if (!string.IsNullOrWhiteSpace(adminEmail))
            {
                Employee? seededAdmin = await db.Employees.FirstOrDefaultAsync(e => e.Id == AdminPrangyaId, ct) ?? throw new InvalidOperationException("The configured demo administrator was not found in the seeded organization.");
                string normalizedEmail = adminEmail.Trim().ToLowerInvariant();
                if (await db.Employees.AnyAsync(e => e.Id != AdminPrangyaId && e.Email.ToLower() == normalizedEmail, ct))
                {
                    throw new InvalidOperationException("DemoSeed:AdminEmail is already assigned to another employee.");
                }

                seededAdmin.Email = normalizedEmail;
                if (!string.IsNullOrWhiteSpace(adminName))
                {
                    seededAdmin.FullName = adminName.Trim();
                }
                await db.SaveChangesAsync(ct);
            }

            return;
        }

        var departments = new List<Department>
        {
            new() { Id = DeptOpsId, Name = "People & Operations", Code = "OPS" },
            new() { Id = DeptEngId, Name = "Engineering", Code = "ENG" },
            new() { Id = DeptProductId, Name = "Product & QA", Code = "PROD" }
        };

        List<Employee> employees = BuildRoster(adminEmail, adminName);

        var deptMap = departments.ToDictionary(d => d.Id, d => d.Name);

        var cycle = new AppraisalCycle
        {
            Id = ActiveCycleId,
            Name = "FY 2026-27 Annual Appraisal",
            FiscalYear = "FY 2026-27",
            Status = CycleStatus.Active,
            GoalSettingStart = new DateOnly(2026, 4, 1),
            GoalSettingEnd = new DateOnly(2026, 5, 15),
            MinKras = 1,
            MaxKras = 8,
            CreatedBy = AdminPrangyaId,
            ActivatedAtUtc = DateTime.UtcNow
        };

        var snapshots = employees.Select(e => new CycleEmployeeSnapshot
        {
            Id = Guid.NewGuid(),
            CycleId = cycle.Id,
            EmployeeId = e.Id,
            DepartmentId = e.DepartmentId,
            DepartmentName = deptMap[e.DepartmentId],
            L1ManagerId = e.L1ManagerId,
            L2ManagerId = e.L2ManagerId,
            Designation = e.Designation,
            SnapshotAtUtc = DateTime.UtcNow
        }).ToList();

        await db.Departments.AddRangeAsync(departments, ct);
        await db.Employees.AddRangeAsync(employees, ct);
        await db.AppraisalCycles.AddAsync(cycle, ct);
        await db.CycleEmployeeSnapshots.AddRangeAsync(snapshots, ct);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>The demo organisation. Usernames are the e-mail local part (for example <c>shrikanth</c>).</summary>
    public static List<Employee> BuildRoster(string? adminEmail = null, string? adminName = null) =>
    [
        new()
        {
            Id = AdminPrangyaId, EmployeeCode = "EMP-001",
            FullName = string.IsNullOrWhiteSpace(adminName)
                ? (string.IsNullOrWhiteSpace(adminEmail) ? "Prangya Priyadarshini" : "Demo Administrator")
                : adminName.Trim(),
            Email = string.IsNullOrWhiteSpace(adminEmail) ? "prangya@andortech.com" : adminEmail.Trim().ToLowerInvariant(),
            Designation = "System Admin", DepartmentId = DeptOpsId, Role = AppRoles.Admin
        },
        new()
        {
            Id = MgrShrikanthId, EmployeeCode = "EMP-002", FullName = "Shrikanth Rao",
            Email = "shrikanth@andortech.com", Designation = "Senior Engineering Manager",
            DepartmentId = DeptEngId, L1ManagerId = AdminPrangyaId, Role = AppRoles.Manager
        },
        new()
        {
            Id = MgrSwopnaId, EmployeeCode = "EMP-003", FullName = "Swopna Rani",
            Email = "swopna@andortech.com", Designation = "Engineering Manager",
            DepartmentId = DeptEngId, L1ManagerId = MgrShrikanthId, L2ManagerId = AdminPrangyaId, Role = AppRoles.Manager
        },
        new()
        {
            Id = EmpRakeshId, EmployeeCode = "EMP-004", FullName = "Rakesh Mandal",
            Email = "rakesh@andortech.com", Designation = "Software Engineer",
            DepartmentId = DeptEngId, L1ManagerId = MgrSwopnaId, L2ManagerId = MgrShrikanthId, Role = AppRoles.Employee
        },
        new()
        {
            Id = EmpReshmaId, EmployeeCode = "EMP-005", FullName = "Reshma Shaikh",
            Email = "reshma@andortech.com", Designation = "Product & QA Engineer",
            DepartmentId = DeptProductId, L1ManagerId = MgrKaruneshId, L2ManagerId = AdminPrangyaId, Role = AppRoles.Employee
        },
        new()
        {
            Id = AdminNirajId, EmployeeCode = "EMP-006", FullName = "Niraj",
            Email = "niraj@andortech.com", Designation = "System Admin",
            DepartmentId = DeptOpsId, Role = AppRoles.Admin
        },
        new()
        {
            Id = MgrKaruneshId, EmployeeCode = "EMP-007", FullName = "Karunesh Mishra",
            Email = "karunesh@andortech.com", Designation = "Product Manager",
            DepartmentId = DeptProductId, L1ManagerId = AdminPrangyaId, Role = AppRoles.Manager
        }
    ];

    /// <summary>
    /// Brings an already-seeded demo database in line with <see cref="BuildRoster"/>: renames, re-parents and
    /// adds the roster people by id, and refreshes their active-cycle snapshot. Other employees are untouched.
    /// </summary>
    private static async Task SyncRosterAsync(OrgDbContext db, CancellationToken ct)
    {
        List<Employee> roster = BuildRoster();
        List<Guid> ids = roster.Select(r => r.Id).ToList();
        Dictionary<Guid, Employee> existing = await db.Employees.Where(e => ids.Contains(e.Id)).ToDictionaryAsync(e => e.Id, ct);
        Dictionary<Guid, string> deptNames = await db.Departments.ToDictionaryAsync(d => d.Id, d => d.Name, ct);

        // Free roster e-mails held by a different row first, so the unique index never sees a duplicate.
        foreach (Employee target in roster)
        {
            if (existing.TryGetValue(target.Id, out Employee? row) && row.Id != AdminPrangyaId &&
                !string.Equals(row.Email, target.Email, StringComparison.OrdinalIgnoreCase))
            {
                row.Email = $"renamed-{row.Id:N}@seed.invalid";
            }
        }

        await db.SaveChangesAsync(ct);

        foreach (Employee target in roster)
        {
            if (!existing.TryGetValue(target.Id, out Employee? row))
            {
                if (!deptNames.ContainsKey(target.DepartmentId))
                {
                    continue;
                }

                db.Employees.Add(target);
                continue;
            }

            if (row.Id != AdminPrangyaId)
            {
                row.FullName = target.FullName;
                row.Email = target.Email;
                row.Designation = target.Designation;
                row.Role = target.Role;
            }
            else if (row.FullName == "Prangya Mishra")
            {
                row.FullName = target.FullName;
            }

            row.EmployeeCode = target.EmployeeCode;
            row.DepartmentId = target.DepartmentId;
            row.L1ManagerId = target.L1ManagerId;
            row.L2ManagerId = target.L2ManagerId;
            row.IsActive = true;
        }

        await db.SaveChangesAsync(ct);

        List<CycleEmployeeSnapshot> snapshots = await db.CycleEmployeeSnapshots
            .Where(s => s.CycleId == ActiveCycleId && ids.Contains(s.EmployeeId))
            .ToListAsync(ct);
        bool cycleExists = await db.AppraisalCycles.AnyAsync(c => c.Id == ActiveCycleId, ct);
        foreach (Employee target in roster.Where(r => deptNames.ContainsKey(r.DepartmentId)))
        {
            CycleEmployeeSnapshot? snapshot = snapshots.FirstOrDefault(s => s.EmployeeId == target.Id);
            if (snapshot is null)
            {
                if (!cycleExists)
                {
                    continue;
                }

                snapshot = new CycleEmployeeSnapshot { Id = Guid.NewGuid(), CycleId = ActiveCycleId, EmployeeId = target.Id };
                db.CycleEmployeeSnapshots.Add(snapshot);
            }

            snapshot.DepartmentId = target.DepartmentId;
            snapshot.DepartmentName = deptNames[target.DepartmentId];
            snapshot.L1ManagerId = target.L1ManagerId;
            snapshot.L2ManagerId = target.L2ManagerId;
            snapshot.Designation = target.Designation;
            snapshot.SnapshotAtUtc = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(ct);
    }
}
