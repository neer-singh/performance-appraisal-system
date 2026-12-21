namespace AppraisalService.Domain;

/// <summary>A copy of rows an Admin deleted, kept so they can be restored.</summary>
public class DeletedRecord
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public string Kind { get; set; } = string.Empty;
    public Guid ItemId { get; set; }
    public string Label { get; set; } = string.Empty;
    public string Payload { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public Guid DeletedById { get; set; }
    public string DeletedByName { get; set; } = string.Empty;
    public DateTime DeletedAtUtc { get; set; }
    public DateTime? RestoredAtUtc { get; set; }
}
