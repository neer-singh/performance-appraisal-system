namespace AppraisalService.Contracts;

public record SaveIdpRequest(
    string? ShortTermGoals,
    string? LongTermGoals,
    string? Strengths,
    string? AreasForImprovement,
    string? DevelopmentActivities,
    string? SupportNeeded,
    string? ProgressTracking);

public record SignIdpRequest(string? Note);

public record ReturnIdpRequest(string? Reason);

public record IdpDto(
    Guid CycleId,
    Guid EmployeeId,
    string ShortTermGoals,
    string LongTermGoals,
    string Strengths,
    string AreasForImprovement,
    string DevelopmentActivities,
    string SupportNeeded,
    string ProgressTracking,
    string? ManagerNote,
    DateTime? EmployeeSignedAtUtc,
    DateTime? ManagerSignedAtUtc,
    DateTime? UpdatedAtUtc,
    string? ReturnReason = null,
    string? ReturnedByName = null);
