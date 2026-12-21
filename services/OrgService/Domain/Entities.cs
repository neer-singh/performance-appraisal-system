namespace OrgService.Domain;

/// <summary>History of closing and reopening a cycle.</summary>
public class CycleEvent
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public string Action { get; set; } = string.Empty;
    public Guid? ActorId { get; set; }
    public string? Reason { get; set; }
    public DateTime AtUtc { get; set; } = DateTime.UtcNow;
}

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

    public ICollection<Employee> Employees { get; set; } = [];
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
    /// <summary>Day-to-day responsibility such as Developer or Scrum Master; chosen from the shared list.</summary>
    public string Responsibility { get; set; } = string.Empty;
    /// <summary>The employee's own list of key responsibilities, one per line (as on the review form).</summary>
    public string KeyResponsibilities { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    /// <summary>Set when an Admin deletes the person; cleared when restored.</summary>
    public DateTime? DeletedAtUtc { get; set; }
    public Guid? DeletedBy { get; set; }
    public string? DeleteReason { get; set; }
    public DateTime JoinedAtUtc { get; set; } = DateTime.UtcNow;

    /// <summary>Permanent Microsoft Entra object ID; set by directory sync or first Entra sign-in.</summary>
    public string? EntraObjectId { get; set; }

    /// <summary>Who owns the record: <c>Manual</c> (Admin Portal) or <c>Entra</c> (directory sync).</summary>
    public string DirectorySource { get; set; } = DirectorySources.Manual;

    public DateTime? LastSyncedAtUtc { get; set; }
}

public static class DirectorySources
{
    public const string Manual = "Manual";
    public const string Entra = "Entra";
}

public class DirectorySyncRun
{
    public Guid Id { get; set; }
    public DateTime StartedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? FinishedAtUtc { get; set; }
    public Guid? TriggeredById { get; set; }
    public string Mode { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public int Created { get; set; }
    public int Updated { get; set; }
    public int Deactivated { get; set; }
    public int Skipped { get; set; }
    public int MissingManagers { get; set; }
    public string? Error { get; set; }
}

public class AccessRequest
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string RequestedRole { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReviewedAtUtc { get; set; }
    public Guid? ReviewerId { get; set; }
    public string? AssignedRole { get; set; }
    public string? DecisionNote { get; set; }
}

public class AppraisalCycle
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string FiscalYear { get; set; } = string.Empty;
    public CycleStatus Status { get; set; } = CycleStatus.Draft;
    /// <summary>MidYear or FinalYear.</summary>
    public string CycleType { get; set; } = "FinalYear";
    /// <summary>The period being reviewed, such as Sep 2025 to Mar 2026.</summary>
    public DateOnly? ReviewPeriodStart { get; set; }
    public DateOnly? ReviewPeriodEnd { get; set; }
    /// <summary>Increment budget of this cycle: average percent per person.</summary>
    public decimal IncrementBudgetPercent { get; set; } = 8m;
    public DateOnly GoalSettingStart { get; set; }
    public DateOnly GoalSettingEnd { get; set; }
    public int MinKras { get; set; } = 1;
    public int MaxKras { get; set; } = 50;
    public Guid CreatedBy { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ActivatedAtUtc { get; set; }
    public DateTime? DeletedAtUtc { get; set; }
    public Guid? DeletedBy { get; set; }
    public string? DeleteReason { get; set; }

    public ICollection<CycleEmployeeSnapshot> Snapshots { get; set; } = [];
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

public class AuthSession
{
    public Guid Id { get; set; }
    public Guid FamilyId { get; set; }
    public Guid UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Role { get; set; } = "Employee";
    public string RefreshTokenHash { get; set; } = string.Empty;
    public DateTime IssuedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime LastActivityUtc { get; set; } = DateTime.UtcNow;
    public DateTime IdleExpiresAtUtc { get; set; }
    public DateTime AbsoluteExpiresAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    public string? RevocationReason { get; set; }
    public string? ReplacedByHash { get; set; }
}

/// <summary>A key granted to one user on top of the defaults for their kind.</summary>
public class UserPermission
{
    public Guid EmployeeId { get; set; }
    public string Key { get; set; } = string.Empty;
}

/// <summary>A pick-list entry (designation or responsibility) that Admins and managers can extend.</summary>
public class LookupOption
{
    public Guid Id { get; set; }
    /// <summary>Designation or Responsibility.</summary>
    public string Kind { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}

/// <summary>One skill an employee reports: how many years and a 1-5 self-rating.</summary>
public class EmployeeSkill
{
    public Guid Id { get; set; }
    public Guid EmployeeId { get; set; }
    public string SkillName { get; set; } = string.Empty;
    public decimal Years { get; set; }
    public int Rating { get; set; }
}
