namespace AppraisalService.Contracts;

public record CreateCalibrationSessionRequest(string Name);
public record CalibrationSessionDto(Guid Id, string Name, DateTime CreatedAtUtc);
public record CalibrationAdjustmentRequest(int Rating, string Reason);
public record CalibrationAdjustmentDto(Guid EmployeeId, int Rating, string Reason, DateTime CreatedAtUtc);
public record CalibrationAuditDto(string Action, string BeforeJson, string AfterJson, string Reason, Guid ActorId, DateTime CreatedAtUtc);
public record CompensationRecommendationRequest(decimal IncrementPercent, bool PromotionRecommended, string Reason,
    string? NewJobTitle = null);
public record CompensationDecisionRequest(string Decision, string Reason);
public record CompensationRecommendationDto(Guid Id, Guid CycleId, Guid EmployeeId, decimal IncrementPercent,
    bool PromotionRecommended, string Reason, string Status, Guid RecommendedById, Guid? ManagerApproverId,
    Guid? AdminApproverId, DateTime CreatedAtUtc, string? NewJobTitle = null);

public record CreateFeedbackRequest(List<Guid>? ProviderIds, string? Note);
public record SubmitFeedbackRequest(int Score, string? Comment);
public record FeedbackResultDto(Guid Id, Guid ProviderId, string ProviderName, string RequestedByName, string? Note,
    int? Score, string? Comment, DateTime? SubmittedAtUtc);
public record FeedbackSentDto(Guid EmployeeId, string EmployeeName, int Asked, int Answered);

public record FeedbackTaskDto(Guid Id, string EmployeeName, string? Note, DateTime? SubmittedAtUtc);
