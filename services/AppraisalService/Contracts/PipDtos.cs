namespace AppraisalService.Contracts;

public record PipStepInput(string Objective, DateOnly StartDate, DateOnly EndDate);
public record CreatePipRequest(string Goal, string SuccessCriteria, List<PipStepInput> Steps);
public record PipAcknowledgementRequest(string Acknowledgement);
public record UpdatePipMilestoneRequest(string Status, string? Objective = null);
public record CreatePipCheckInRequest(Guid? MilestoneId, string Note);
public record PipDecisionRequest(string Reason);
public record PipMilestoneDto(Guid Id, int DayNumber, DateTime DueAtUtc, string Objective, string Status, DateTime? CompletedAtUtc, DateOnly? StartDate = null);
public record PipCheckInDto(Guid Id, Guid? MilestoneId, Guid AuthorId, string Note, DateTime CreatedAtUtc);
public record PipPlanDto(
    Guid Id, Guid CycleId, Guid EmployeeId, Guid CreatedById, string Goal, string SuccessCriteria,
    string Status, DateTime StartedAtUtc, DateTime? ActivatedAtUtc, DateTime? EmployeeAcknowledgedAtUtc,
    string? EmployeeAcknowledgement, Guid? CosignedById, DateTime? CosignedAtUtc,
    List<PipMilestoneDto> Milestones, List<PipCheckInDto> CheckIns);
