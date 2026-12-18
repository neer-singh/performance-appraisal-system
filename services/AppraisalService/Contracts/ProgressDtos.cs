namespace AppraisalService.Contracts;

/// <summary>Where one person stands in the review cycle, one flag per step.</summary>
public record CycleProgressRowDto(
    Guid EmployeeId,
    string EmployeeCode,
    string FullName,
    string Project,
    string? Manager,
    string Goals,
    string SelfReview,
    bool ManagerReviewed,
    bool NeedsSeniorReview,
    bool SeniorReviewed,
    bool Calibrated,
    bool EmployeeSigned,
    bool ManagerSigned,
    string Idp);
