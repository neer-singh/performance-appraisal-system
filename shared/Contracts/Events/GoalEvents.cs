namespace Contracts.Events;

public record GoalSubmittedEvent
{
    public Guid CorrelationId { get; init; }
    public Guid CycleId { get; init; }
    public string CycleName { get; init; } = string.Empty;
    public Guid GoalPlanId { get; init; }
    public Guid EmployeeId { get; init; }
    public string EmployeeName { get; init; } = string.Empty;
    public string EmployeeEmail { get; init; } = string.Empty;
    public Guid? L1ManagerId { get; init; }
    public string? L1ManagerName { get; init; }
    public string? L1ManagerEmail { get; init; }
    public int KraCount { get; init; }
    public decimal TotalWeightage { get; init; }
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}

public record GoalReviewedEvent
{
    public Guid CorrelationId { get; init; }
    public Guid CycleId { get; init; }
    public string CycleName { get; init; } = string.Empty;
    public Guid GoalPlanId { get; init; }
    public Guid EmployeeId { get; init; }
    public string EmployeeName { get; init; } = string.Empty;
    public string EmployeeEmail { get; init; } = string.Empty;
    public Guid ReviewerId { get; init; }
    public string ReviewerName { get; init; } = string.Empty;
    public string Decision { get; init; } = string.Empty; // Approved | ChangesRequested
    public string? Comment { get; init; }
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}

public record GoalUnlockedEvent
{
    public Guid CorrelationId { get; init; }
    public Guid CycleId { get; init; }
    public string CycleName { get; init; } = string.Empty;
    public Guid GoalPlanId { get; init; }
    public Guid EmployeeId { get; init; }
    public string EmployeeName { get; init; } = string.Empty;
    public string EmployeeEmail { get; init; } = string.Empty;
    public Guid UnlockedByHrId { get; init; }
    public string UnlockedByHrName { get; init; } = string.Empty;
    public string Reason { get; init; } = string.Empty;
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}
