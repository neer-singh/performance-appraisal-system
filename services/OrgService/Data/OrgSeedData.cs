using Contracts.Security;

using Microsoft.EntityFrameworkCore;

using OrgService.Domain;

namespace OrgService.Data;

public static class OrgSeedData
{
    public static readonly Guid DeptOpsId = Guid.Parse("11111111-1111-1111-1111-111111111101");
    public static readonly Guid DeptEngId = Guid.Parse("11111111-1111-1111-1111-111111111102");
    public static readonly Guid DeptProductId = Guid.Parse("11111111-1111-1111-1111-111111111103");

    // 5 Hardcoded Users across 3 Roles (Admin, Manager, Employee) with Manager-under-Manager hierarchy
    public static readonly Guid AdminPrangyaId = Guid.Parse("22222222-2222-2222-2222-222222222201");
    public static readonly Guid MgrNirajId = Guid.Parse("22222222-2222-2222-2222-222222222202");
    public static readonly Guid MgrKavitaId = Guid.Parse("22222222-2222-2222-2222-222222222203");
    public static readonly Guid EmpAaravId = Guid.Parse("22222222-2222-2222-2222-222222222204");
    public static readonly Guid EmpPriyaId = Guid.Parse("22222222-2222-2222-2222-222222222205");

    public static readonly Guid ActiveCycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");

    public static async Task SeedAsync(
        OrgDbContext db,
        CancellationToken ct = default,
        string? adminEmail = null,
        string? adminName = null)
    {
        if (await db.Departments.AnyAsync(ct))
        {
            if (!string.IsNullOrWhiteSpace(adminEmail))
            {
                Employee? seededAdmin = await db.Employees.FirstOrDefaultAsync(e => e.Id == AdminPrangyaId, ct) ?? throw new InvalidOperationException("The configured demo administrator was not found in the seeded organization.");
                string normalizedEmail = adminEmail.Trim().ToLowerInvariant();
                if (await db.Employees.AnyAsync(e => e.Id != AdminPrangyaId && e.Email.Equals(normalizedEmail, StringComparison.CurrentCultureIgnoreCase), ct))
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

        // 5 Hardcoded Users:
        // 1. Prangya Mishra -> Admin
        // 2. Niraj Singh    -> Manager (Senior Manager, manages Kavita + skip-level over Aarav & Priya)
        // 3. Kavita Rao     -> Manager (Sub-Manager reporting to Niraj, directly manages Aarav & Priya)
        // 4. Aarav Mehta    -> Employee (L1: Kavita, L2: Niraj)
        // 5. Priya Nair     -> Employee (L1: Kavita, L2: Niraj)
        var employees = new List<Employee>
        {
            new()
            {
                Id = AdminPrangyaId,
                EmployeeCode = "EMP-001",
                FullName = string.IsNullOrWhiteSpace(adminName)
                    ? (string.IsNullOrWhiteSpace(adminEmail) ? "Prangya Mishra" : "Demo Administrator")
                    : adminName.Trim(),
                Email = string.IsNullOrWhiteSpace(adminEmail) ? "prangya@andortech.com" : adminEmail.Trim().ToLowerInvariant(),
                Designation = "Director & System Admin",
                DepartmentId = DeptOpsId, L1ManagerId = null, L2ManagerId = null, Role = AppRoles.Admin
            },
            new()
            {
                Id = MgrNirajId, EmployeeCode = "EMP-002", FullName = "Niraj Singh",
                Email = "niraj@andortech.com", Designation = "Senior Engineering Manager",
                DepartmentId = DeptEngId, L1ManagerId = null, L2ManagerId = null, Role = AppRoles.Manager
            },
            new()
            {
                Id = MgrKavitaId, EmployeeCode = "EMP-003", FullName = "Kavita Rao",
                Email = "kavita@andortech.com", Designation = "Engineering Manager",
                DepartmentId = DeptEngId, L1ManagerId = MgrNirajId, L2ManagerId = null, Role = AppRoles.Manager
            },
            new()
            {
                Id = EmpAaravId, EmployeeCode = "EMP-004", FullName = "Aarav Mehta",
                Email = "aarav@andortech.com", Designation = "Senior Software Engineer",
                DepartmentId = DeptEngId, L1ManagerId = MgrKavitaId, L2ManagerId = MgrNirajId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpPriyaId, EmployeeCode = "EMP-005", FullName = "Priya Nair",
                Email = "priya@andortech.com", Designation = "Product & QA Engineer",
                DepartmentId = DeptProductId, L1ManagerId = MgrKavitaId, L2ManagerId = MgrNirajId, Role = AppRoles.Employee
            }
        };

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
}
