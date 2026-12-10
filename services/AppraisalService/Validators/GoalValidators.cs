using AppraisalService.Contracts;
using FluentValidation;

namespace AppraisalService.Validators;

public class KpiInputValidator : AbstractValidator<KpiInput>
{
    public KpiInputValidator()
    {
        RuleFor(x => x.MetricName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.TargetValue).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Unit).NotEmpty().MaximumLength(40);
        RuleFor(x => x.MeasurementMethod).MaximumLength(500);
    }
}

public class KraInputValidator : AbstractValidator<KraInput>
{
    public KraInputValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.Weightage).GreaterThan(0m).LessThanOrEqualTo(100m);
        RuleFor(x => x.Kpis).NotEmpty().WithMessage("Each KRA must have at least one KPI.");
        RuleForEach(x => x.Kpis).SetValidator(new KpiInputValidator());
    }
}

public class SaveGoalPlanValidator : AbstractValidator<SaveGoalPlanRequest>
{
    public SaveGoalPlanValidator()
    {
        RuleFor(x => x.Kras).NotNull();
        RuleForEach(x => x.Kras).SetValidator(new KraInputValidator());
        RuleFor(x => x.Kras.Sum(k => k.Weightage))
            .LessThanOrEqualTo(100.00m)
            .WithMessage("Total KRA weightage cannot exceed 100.00%.");
    }
}

public class ReviewGoalPlanValidator : AbstractValidator<ReviewGoalPlanRequest>
{
    public ReviewGoalPlanValidator()
    {
        RuleFor(x => x.Decision)
            .Must(d => d is "Approved" or "ChangesRequested")
            .WithMessage("Decision must be either 'Approved' or 'ChangesRequested'.");

        RuleFor(x => x.Comment)
            .NotEmpty()
            .When(x => x.Decision == "ChangesRequested")
            .WithMessage("A review comment is required when requesting changes.");
    }
}

public class UnlockGoalPlanValidator : AbstractValidator<UnlockGoalPlanRequest>
{
    public UnlockGoalPlanValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().MinimumLength(5).MaximumLength(1000);
    }
}
