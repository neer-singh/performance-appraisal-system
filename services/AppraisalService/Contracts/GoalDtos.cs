using FluentValidation;

namespace AppraisalService.Contracts;

public record KpiInput(
    string MetricName,
    string TargetValue,
    string Unit,
    string MeasurementMethod,
    string Direction = "Higher");

public record KraInput(
    string Title,
    string Description,
    decimal Weightage = 0m,
    List<KpiInput>? Kpis = null,
    string Category = "Objective",
    string? PerformanceMeasure = null,
    DateOnly? StartDate = null,
    DateOnly? EndDate = null);

/// <summary>A manager or Admin may also set the goal's dates here.</summary>
public record UpdateGoalStatusRequest(string Status, DateOnly? StartDate = null, DateOnly? EndDate = null);

public record RateGoalRequest(int Rating);

public record AddGoalRequest(string Title, string Category, string? Description, string? PerformanceMeasure = null,
    DateOnly? StartDate = null, DateOnly? EndDate = null);

public record GoalEditRequest(string Reason);

public record GoalEditDecisionRequest(bool Approve);

public record EditGoalRequest(string Title, string Category, string? Description, string? PerformanceMeasure = null,
    DateOnly? StartDate = null, DateOnly? EndDate = null);

public record SaveGoalPlanRequest(List<KraInput> Kras);

public record KraCommentInput(Guid KraId, string Comment);

public record ReviewGoalPlanRequest(string Decision, string? Comment, List<KraCommentInput>? KraComments = null,
    DateTime? SeenUpdatedAtUtc = null);


public record KpiDto(
    Guid Id,
    string MetricName,
    string TargetValue,
    string Unit,
    string MeasurementMethod,
    int SortOrder,
    string Direction = "Higher");

public record KraDto(
    Guid Id,
    string Title,
    string Description,
    decimal Weightage,
    int SortOrder,
    List<KpiDto> Kpis,
    string Category = "Objective",
    string Status = "NotStarted",
    int? ManagerRating = null,
    string EditRequestStatus = "None",
    string? EditRequestReason = null,
    string PerformanceMeasure = "",
    DateOnly? StartDate = null,
    DateOnly? EndDate = null,
    DateTime? DoneAtUtc = null,
    DateTime? ClosedAtUtc = null);

public record KraCommentDto(Guid KraId, string KraTitle, string Comment);

public record KraReviewDto(
    Guid Id,
    Guid ReviewerId,
    string ReviewerName,
    string ReviewerRole,
    string Decision,
    string? Comment,
    DateTime CreatedAtUtc,
    List<KraCommentDto> KraComments);

public record GoalPlanDto(
    Guid? Id,
    Guid CycleId,
    Guid EmployeeId,
    string Status,
    decimal TotalWeightage,
    DateTime? SubmittedAtUtc,
    DateTime? ApprovedAtUtc,
    Guid? ApprovedBy,
    DateTime? LockedAtUtc,
    DateTime? UpdatedAtUtc,
    List<KraDto> Kras,
    List<KraReviewDto> Reviews);

public record TeamGoalRowDto(
    Guid EmployeeId,
    string EmployeeCode,
    string FullName,
    string Email,
    string Designation,
    string DepartmentName,
    string Role,
    Guid? L1ManagerId,
    string? L1ManagerName,
    string Relationship,
    string Status,
    int KraCount,
    decimal TotalWeightage,
    DateTime? UpdatedAtUtc,
    DateTime? JoinedAtUtc = null);

public record AuditEventDto(
    Guid Id,
    Guid ActorId,
    string ActorRole,
    string Action,
    string? Reason,
    DateTime CreatedAtUtc);
