namespace AppraisalService.Contracts;

public record ReviewReasonRequest(string? Reason);

public record ReviewFlowDto(Guid EmployeeId, string Status);

public record TeamReviewStatusDto(Guid EmployeeId, string Status, bool SelfSkipped);
