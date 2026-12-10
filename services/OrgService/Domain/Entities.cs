namespace OrgService.Domain;

public enum CycleStatus
{
    Draft = 0,
    Active = 1,
    Closed = 2
}

public class Department
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Employee> Employees { get; set; } = new List<Employee>();
}

public class Employee
{
    public Guid Id { get; set; }
    public string EmployeeCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Designation { get; set; } = string.Empty;
    public Guid DepartmentId { get; set; }
    public Department? Department { get; set; }
    public Guid? L1ManagerId { get; set; }
    public Guid? L2ManagerId { get; set; }
    public string Role { get; set; } = "Employee"; // Employee | L1Manager | L2Manager | HR
    public bool IsActive { get; set; } = true;
    public DateTime JoinedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AppraisalCycle
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string FiscalYear { get; set; } = string.Empty;
    public CycleStatus Status { get; set; } = CycleStatus.Draft;
    public DateOnly GoalSettingStart { get; set; }
    public DateOnly GoalSettingEnd { get; set; }
    public int MinKras { get; set; } = 1;
    public int MaxKras { get; set; } = 8;
    public Guid CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ActivatedAtUtc { get; set; }

    public ICollection<CycleEmployeeSnapshot> Snapshots { get; set; } = new List<CycleEmployeeSnapshot>();
}

public class CycleEmployeeSnapshot
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public AppraisalCycle? Cycle { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid DepartmentId { get; set; }
    public string DepartmentName { get; set; } = string.Empty;
    public Guid? L1ManagerId { get; set; }
    public Guid? L2ManagerId { get; set; }
    public string Designation { get; set; } = string.Empty;
    public DateTime SnapshotAtUtc { get; set; } = DateTime.UtcNow;
}
