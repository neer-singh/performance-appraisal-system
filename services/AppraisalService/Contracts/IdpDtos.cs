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
    DateTime? UpdatedAtUtc);
