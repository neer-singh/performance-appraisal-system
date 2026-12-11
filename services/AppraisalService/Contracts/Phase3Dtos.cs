namespace AppraisalService.Contracts;

public record NominatePeersRequest(List<Guid> ReviewerIds);
public record PeerNominationDto(Guid Id, Guid ReviewerId, string Status);
public record PeerNominationStatusDto(Guid Id, string Status);
public record PeerFeedbackInvitationDto(Guid Id, Guid EmployeeId, string Status, bool HasSubmitted);
public record SubmitPeerFeedbackRequest(int Score, string Quote);
public record PeerFeedbackAggregateDto(bool Available, decimal? AverageScore, int ResponseCount);
public record CreateCalibrationSessionRequest(string Name);
public record CalibrationSessionDto(Guid Id, string Name, DateTime CreatedAtUtc);
public record CalibrationAdjustmentRequest(int Performance, int Potential, string Reason);
public record CalibrationAdjustmentDto(Guid EmployeeId, int Performance, int Potential, string Reason, DateTime CreatedAtUtc);
public record CalibrationAuditDto(string Action, string BeforeJson, string AfterJson, string Reason, Guid ActorId, DateTime CreatedAtUtc);
public record CompensationRecommendationRequest(decimal IncrementPercent, bool PromotionRecommended, string Reason);
public record CompensationDecisionRequest(string Decision, string Reason);
public record CompensationRecommendationDto(Guid Id, Guid CycleId, Guid EmployeeId, decimal IncrementPercent,
    bool PromotionRecommended, string Reason, string Status, Guid RecommendedById, Guid? ManagerApproverId,
    Guid? AdminApproverId, DateTime CreatedAtUtc);
