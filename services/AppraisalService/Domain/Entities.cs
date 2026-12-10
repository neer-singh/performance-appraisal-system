namespace AppraisalService.Domain;

public enum GoalPlanStatus
{
    Draft = 0,
    Submitted = 1,
    ChangesRequested = 2,
    Approved = 3,
    Locked = 4
}

public class GoalPlan
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public GoalPlanStatus Status { get; set; } = GoalPlanStatus.Draft;
    public DateTime? SubmittedAtUtc { get; set; }
    public DateTime? ApprovedAtUtc { get; set; }
    public Guid? ApprovedBy { get; set; }
    public DateTime? LockedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Kra> Kras { get; set; } = new List<Kra>();
    public ICollection<KraReview> Reviews { get; set; } = new List<KraReview>();
}

public class Kra
{
    public Guid Id { get; set; }
    public Guid GoalPlanId { get; set; }
    public GoalPlan? GoalPlan { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Weightage { get; set; }
    public int SortOrder { get; set; }

    public ICollection<Kpi> Kpis { get; set; } = new List<Kpi>();
}

public class Kpi
{
    public Guid Id { get; set; }
    public Guid KraId { get; set; }
    public Kra? Kra { get; set; }
    public string MetricName { get; set; } = string.Empty;
    public string TargetValue { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public string MeasurementMethod { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

public class KraReview
{
    public Guid Id { get; set; }
    public Guid GoalPlanId { get; set; }
    public GoalPlan? GoalPlan { get; set; }
    public Guid ReviewerId { get; set; }
    public string ReviewerName { get; set; } = string.Empty;
    public string ReviewerRole { get; set; } = string.Empty;
    public string Decision { get; set; } = string.Empty; // Approved | ChangesRequested | Unlocked | Locked
    public string? Comment { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AuditLog
{
    public Guid Id { get; set; }
    public Guid ActorId { get; set; }
    public string ActorRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public string? BeforeJson { get; set; }
    public string? AfterJson { get; set; }
    public string? Reason { get; set; }
    public string CorrelationId { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
