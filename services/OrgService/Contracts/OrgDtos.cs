using FluentValidation;

namespace OrgService.Contracts;

public record CreateCycleRequest(
    string Name,
    string FiscalYear,
    DateOnly GoalSettingStart,
    DateOnly GoalSettingEnd,
    int MinKras = 1,
    int MaxKras = 8);

public class CreateCycleValidator : AbstractValidator<CreateCycleRequest>
{
    public CreateCycleValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(160);
        RuleFor(x => x.FiscalYear).NotEmpty().MaximumLength(32);
        RuleFor(x => x.GoalSettingEnd).GreaterThanOrEqualTo(x => x.GoalSettingStart)
            .WithMessage("Goal setting end date must be on or after start date.");
        RuleFor(x => x.MinKras).InclusiveBetween(1, 10);
        RuleFor(x => x.MaxKras).GreaterThanOrEqualTo(x => x.MinKras).LessThanOrEqualTo(15);
    }
}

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
    string Role);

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
    DateTime? ActivatedAtUtc);

public record CanManageResponse(bool CanManage, string Relationship);
