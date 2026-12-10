using FluentValidation;

namespace AppraisalService.Contracts;

public record KpiInput(
    string MetricName,
    string TargetValue,
    string Unit,
    string MeasurementMethod);

public record KraInput(
    string Title,
    string Description,
    decimal Weightage,
    List<KpiInput> Kpis);

public record SaveGoalPlanRequest(List<KraInput> Kras);

public record ReviewGoalPlanRequest(string Decision, string? Comment);

public record UnlockGoalPlanRequest(string Reason);

public record KpiDto(
    Guid Id,
    string MetricName,
    string TargetValue,
    string Unit,
    string MeasurementMethod,
    int SortOrder);

public record KraDto(
    Guid Id,
    string Title,
    string Description,
    decimal Weightage,
    int SortOrder,
    List<KpiDto> Kpis);

public record KraReviewDto(
    Guid Id,
    Guid ReviewerId,
    string ReviewerName,
    string ReviewerRole,
    string Decision,
    string? Comment,
    DateTime CreatedAtUtc);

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
    DateTime? UpdatedAtUtc);

public record AuditEventDto(
    Guid Id,
    Guid ActorId,
    string ActorRole,
    string Action,
    string? Reason,
    DateTime CreatedAtUtc);
