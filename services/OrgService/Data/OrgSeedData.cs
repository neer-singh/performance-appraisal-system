using Contracts.Security;
using Microsoft.EntityFrameworkCore;
using OrgService.Domain;

namespace OrgService.Data;

public static class OrgSeedData
{
    public static readonly Guid DeptHrId = Guid.Parse("11111111-1111-1111-1111-111111111101");
    public static readonly Guid DeptEngId = Guid.Parse("11111111-1111-1111-1111-111111111102");
    public static readonly Guid DeptProductId = Guid.Parse("11111111-1111-1111-1111-111111111103");

    public static readonly Guid HrMeeraId = Guid.Parse("22222222-2222-2222-2222-222222222201");
    public static readonly Guid L2PrangyaId = Guid.Parse("22222222-2222-2222-2222-222222222202");
    public static readonly Guid L1NirajId = Guid.Parse("22222222-2222-2222-2222-222222222203");
    public static readonly Guid L1KavitaId = Guid.Parse("22222222-2222-2222-2222-222222222204");

    public static readonly Guid EmpAaravId = Guid.Parse("22222222-2222-2222-2222-222222222205");
    public static readonly Guid EmpPriyaId = Guid.Parse("22222222-2222-2222-2222-222222222206");
    public static readonly Guid EmpRohanId = Guid.Parse("22222222-2222-2222-2222-222222222207");
    public static readonly Guid EmpVikramId = Guid.Parse("22222222-2222-2222-2222-222222222208");
    public static readonly Guid EmpSnehaId = Guid.Parse("22222222-2222-2222-2222-222222222209");
    public static readonly Guid EmpAnanyaId = Guid.Parse("22222222-2222-2222-2222-222222222210");

    public static readonly Guid ActiveCycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");

    public static async Task SeedAsync(OrgDbContext db, CancellationToken ct = default)
    {
        if (await db.Departments.AnyAsync(ct))
        {
            // Idempotently upgrade legacy @company.local or @andortech.com seed emails to @andortech.com
            var legacyEmployees = await db.Employees
                .Where(e => e.Email.EndsWith("@company.local") || e.Email.EndsWith("@andortech.com"))
                .ToListAsync(ct);
            if (legacyEmployees.Count > 0)
            {
                foreach (var emp in legacyEmployees)
                {
                    emp.Email = emp.Email
                        .Replace("@company.local", "@andortech.com", StringComparison.OrdinalIgnoreCase)
                        .Replace("@andortech.com", "@andortech.com", StringComparison.OrdinalIgnoreCase);
                }
                await db.SaveChangesAsync(ct);
            }
            return;
        }

        var departments = new List<Department>
        {
            new() { Id = DeptHrId, Name = "Human Resources", Code = "HR" },
            new() { Id = DeptEngId, Name = "Engineering", Code = "ENG" },
            new() { Id = DeptProductId, Name = "Product & Design", Code = "PROD" }
        };

        var employees = new List<Employee>
        {
            new()
            {
                Id = HrMeeraId, EmployeeCode = "EMP-001", FullName = "Meera Krishnan",
                Email = "meera.hr@andortech.com", Designation = "People Operations Lead",
                DepartmentId = DeptHrId, L1ManagerId = L2PrangyaId, L2ManagerId = null, Role = AppRoles.Hr
            },
            new()
            {
                Id = L2PrangyaId, EmployeeCode = "EMP-002", FullName = "Prangya Mishra",
                Email = "prangya.director@andortech.com", Designation = "Director of Operations & Tech",
                DepartmentId = DeptEngId, L1ManagerId = null, L2ManagerId = null, Role = AppRoles.L2Manager
            },
            new()
            {
                Id = L1NirajId, EmployeeCode = "EMP-003", FullName = "Niraj Singh",
                Email = "niraj.l1@andortech.com", Designation = "Engineering Manager",
                DepartmentId = DeptEngId, L1ManagerId = L2PrangyaId, L2ManagerId = null, Role = AppRoles.L1Manager
            },
            new()
            {
                Id = L1KavitaId, EmployeeCode = "EMP-004", FullName = "Kavita Rao",
                Email = "kavita.l1@andortech.com", Designation = "Product Lead",
                DepartmentId = DeptProductId, L1ManagerId = L2PrangyaId, L2ManagerId = null, Role = AppRoles.L1Manager
            },
            new()
            {
                Id = EmpAaravId, EmployeeCode = "EMP-005", FullName = "Aarav Mehta",
                Email = "aarav.mehta@andortech.com", Designation = "Senior Backend Engineer",
                DepartmentId = DeptEngId, L1ManagerId = L1NirajId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpPriyaId, EmployeeCode = "EMP-006", FullName = "Priya Nair",
                Email = "priya.nair@andortech.com", Designation = "Full-Stack Engineer",
                DepartmentId = DeptEngId, L1ManagerId = L1NirajId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpRohanId, EmployeeCode = "EMP-007", FullName = "Rohan Kulkarni",
                Email = "rohan.kulkarni@andortech.com", Designation = "QA Automation Engineer",
                DepartmentId = DeptEngId, L1ManagerId = L1NirajId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpVikramId, EmployeeCode = "EMP-008", FullName = "Vikram Desai",
                Email = "vikram.desai@andortech.com", Designation = "Platform Engineer",
                DepartmentId = DeptEngId, L1ManagerId = L1NirajId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpSnehaId, EmployeeCode = "EMP-009", FullName = "Sneha Iyer",
                Email = "sneha.iyer@andortech.com", Designation = "Senior Product Analyst",
                DepartmentId = DeptProductId, L1ManagerId = L1KavitaId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
            },
            new()
            {
                Id = EmpAnanyaId, EmployeeCode = "EMP-010", FullName = "Ananya Sharma",
                Email = "ananya.sharma@andortech.com", Designation = "Product Designer",
                DepartmentId = DeptProductId, L1ManagerId = L1KavitaId, L2ManagerId = L2PrangyaId, Role = AppRoles.Employee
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
            CreatedBy = HrMeeraId,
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
