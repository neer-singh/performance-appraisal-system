using Contracts.Security;

using FluentValidation;

namespace OrgService.Contracts;

public record CreateCycleRequest(
    string Name,
    string FiscalYear,
    DateOnly GoalSettingStart,
    DateOnly GoalSettingEnd,
    int MinKras = 1,
    int MaxKras = 50,
    string CycleType = "FinalYear",
    DateOnly? ReviewPeriodStart = null,
    DateOnly? ReviewPeriodEnd = null,
    decimal IncrementBudgetPercent = 8m);

public class CreateCycleValidator : AbstractValidator<CreateCycleRequest>
{
    public CreateCycleValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(160);
        RuleFor(x => x.FiscalYear).NotEmpty().MaximumLength(32);
        RuleFor(x => x.CycleType).Must(t => t is "MidYear" or "FinalYear")
            .WithMessage("Cycle type must be Mid-year or Final-year.");
        RuleFor(x => x.GoalSettingEnd).GreaterThanOrEqualTo(x => x.GoalSettingStart)
            .WithMessage("Goal setting end date must be on or after start date.");
        RuleFor(x => x.ReviewPeriodEnd).GreaterThanOrEqualTo(x => x.ReviewPeriodStart)
            .When(x => x.ReviewPeriodStart.HasValue && x.ReviewPeriodEnd.HasValue)
            .WithMessage("Review period end date must be on or after start date.");
        RuleFor(x => x.MinKras).InclusiveBetween(1, 10);
        RuleFor(x => x.IncrementBudgetPercent).InclusiveBetween(0, 100)
            .WithMessage("Increment budget must be from 0 to 100 percent.");
        RuleFor(x => x.MaxKras).GreaterThanOrEqualTo(x => x.MinKras).LessThanOrEqualTo(50);
    }
}

public record CreateUserRequest(
    string EmployeeCode,
    string FullName,
    string Email,
    string Designation,
    Guid DepartmentId,
    Guid? L1ManagerId,
    string Role,
    string? Responsibility = null,
    DateOnly? JoinedOn = null,
    string? KeyResponsibilities = null);

public record UpdateUserRequest(
    string FullName,
    string Designation,
    Guid DepartmentId,
    Guid? L1ManagerId,
    string Role,
    bool IsActive = true,
    string? Responsibility = null,
    DateOnly? JoinedOn = null,
    string? KeyResponsibilities = null);

public class CreateUserValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserValidator()
    {
        RuleFor(x => x.EmployeeCode).NotEmpty().MaximumLength(32);
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(x => x.Designation).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Responsibility).MaximumLength(80);
        RuleFor(x => x.KeyResponsibilities).MaximumLength(2000);
        RuleFor(x => x.Role).Must(r => r is AppRoles.Admin or AppRoles.Manager or AppRoles.Employee)
            .WithMessage("Role must be Admin, Manager, or Employee.");
        RuleFor(x => x.L1ManagerId)
            .NotNull()
            .When(x => string.Equals(x.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
            .WithMessage("Every Employee must have an assigned Manager.");
    }
}

public class UpdateUserValidator : AbstractValidator<UpdateUserRequest>
{
    public UpdateUserValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Designation).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Responsibility).MaximumLength(80);
        RuleFor(x => x.KeyResponsibilities).MaximumLength(2000);
        RuleFor(x => x.Role).Must(r => r is AppRoles.Admin or AppRoles.Manager or AppRoles.Employee)
            .WithMessage("Role must be Admin, Manager, or Employee.");
        RuleFor(x => x.L1ManagerId)
            .NotNull()
            .When(x => string.Equals(x.Role, AppRoles.Employee, StringComparison.OrdinalIgnoreCase))
            .WithMessage("Every Employee must have an assigned Manager.");
    }
}

public record DepartmentDto(Guid Id, string Name, string Code);

public record AddDepartmentRequest(string Name);

/// <summary>One person from an imported sheet. Project is the project or team name; ManagerCode is the manager's employee ID.</summary>
public record ImportUserRow(
    string EmployeeCode,
    string FullName,
    string Email,
    string JobTitle,
    string Project,
    string? ManagerCode,
    string? UserType,
    string? Responsibility,
    DateOnly? JoinedOn,
    string? KeyResponsibilities);

public record ImportUsersRequest(List<ImportUserRow> Rows);

public record ImportRowError(int Row, string Message);

public record ImportUsersResult(int Created, List<ImportRowError> Errors);

public record EmployeeSummaryDto(
    Guid Id,
    string EmployeeCode,
    string FullName,
    string Email,
    string Designation,
    Guid DepartmentId,
    string DepartmentName,
    Guid? L1ManagerId,
    string? L1ManagerName,
    string? L1ManagerEmail,
    Guid? L2ManagerId,
    string? L2ManagerName,
    string Role,
    bool IsActive = true,
    string Responsibility = "",
    DateTime? JoinedAtUtc = null,
    string KeyResponsibilities = "");

public record CycleDto(
    Guid Id,
    string Name,
    string FiscalYear,
    string Status,
    DateOnly GoalSettingStart,
    DateOnly GoalSettingEnd,
    int MinKras,
    int MaxKras,
    int SnapshotCount,
    DateTime CreatedAtUtc,
    DateTime? ActivatedAtUtc,
    string CycleType = "FinalYear",
    DateOnly? ReviewPeriodStart = null,
    DateOnly? ReviewPeriodEnd = null,
    decimal IncrementBudgetPercent = 8m);

public record CanManageResponse(bool CanManage, string Relationship);

public record IssueAuthSessionRequest(
    Guid UserId,
    string Email,
    string FullName,
    string Role,
    int IdleTimeoutMinutes = 20,
    int AbsoluteTimeoutHours = 12);

public record RotateAuthSessionRequest(
    string RefreshToken,
    int IdleTimeoutMinutes = 20);

public record RevokeAuthSessionRequest(
    Guid? SessionId,
    string? RefreshToken,
    bool RevokeAllForUser = false,
    Guid? UserId = null,
    string? Email = null,
    string? Reason = null);

public record IssuedAuthSessionDto(
    Guid SessionId,
    Guid UserId,
    string Email,
    string FullName,
    string Role,
    string RefreshToken,
    DateTime IssuedAtUtc,
    DateTime IdleExpiresAtUtc,
    DateTime AbsoluteExpiresAtUtc);

public record RevokedSessionsDto(List<Guid> RevokedSessionIds);

public record RunDirectorySyncRequest(string Mode, bool AllowMissingManagers = false);

public record LookupNameRequest(string Name);

public record SkillInput(string SkillName, decimal Years, int Rating);

public record SaveSkillsRequest(List<SkillInput> Skills);

public record SkillDto(Guid Id, string SkillName, decimal Years, int Rating);

public record DeleteOrgRecordRequest(string? Kind, Guid ItemId, string? Reason);

public record DeletedOrgRecordDto(Guid Id, string Kind, string Label, string By, string Reason, DateTime DeletedAtUtc);

public record TeamSkillDto(Guid EmployeeId, string SkillName, decimal Years, int Rating);

public class SaveSkillsValidator : AbstractValidator<SaveSkillsRequest>
{
    public SaveSkillsValidator()
    {
        RuleFor(x => x.Skills).NotNull().Must(s => s is null || s.Count <= 40).WithMessage("At most 40 skills.");
        RuleForEach(x => x.Skills).ChildRules(s =>
        {
            s.RuleFor(k => k.SkillName).NotEmpty().MaximumLength(60);
            s.RuleFor(k => k.Years).InclusiveBetween(0m, 50m).WithMessage("Years must be between 0 and 50.");
            s.RuleFor(k => k.Rating).InclusiveBetween(1, 5).WithMessage("Rating must be between 1 and 5.");
        });
        RuleFor(x => x.Skills)
            .Must(s => s is null || s.Select(k => k.SkillName?.Trim().ToLowerInvariant()).Distinct().Count() == s.Count)
            .WithMessage("Each skill can be listed only once.");
    }
}
