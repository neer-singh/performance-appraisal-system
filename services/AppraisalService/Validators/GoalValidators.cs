using AppraisalService.Contracts;

using FluentValidation;

namespace AppraisalService.Validators;

public static class GoalOptions
{
    public static readonly string[] Categories = ["Objective", "Behaviour", "Innovative", "PersonalDevelopment"];
    public static readonly string[] Statuses = ["NotStarted", "InProgress", "Completed", "Closed"];

    public const string DateOrder = "The end date cannot be before the start date.";

    public static bool DatesInOrder(DateOnly? start, DateOnly? end) => start is null || end is null || end >= start;

    public static bool IsDone(string status) => status is "Completed" or "Closed";

    public static int StatusRank(string? status) => Array.FindIndex(Statuses, x => x == status);
}

public static class KpiUnits
{
    public static string NormalizeDirection(string? direction) =>
        string.Equals(direction?.Trim(), "Lower", StringComparison.OrdinalIgnoreCase) ? "Lower" : "Higher";

    public static readonly string[] All = ["%", "count", "score", "points", "mins", "hours", "days", "INR"];
}

public class KpiInputValidator : AbstractValidator<KpiInput>
{
    public KpiInputValidator()
    {
        RuleFor(x => x.MetricName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.TargetValue).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Unit)
            .NotEmpty()
            .Must(u => KpiUnits.All.Contains(u?.Trim(), StringComparer.OrdinalIgnoreCase))
            .WithMessage("Unit must be one of: " + string.Join(", ", KpiUnits.All) + ".");
        RuleFor(x => x.TargetValue)
            .Must(t => decimal.TryParse(t?.Trim(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out _))
            .WithMessage("Target must be a number.");
        RuleFor(x => x)
            .Must(k => !string.Equals(k.Unit?.Trim(), "%", StringComparison.Ordinal)
                || !decimal.TryParse(k.TargetValue?.Trim(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out decimal v)
                || (v >= 0m && v <= 100m))
            .WithMessage("A percent target must be between 0 and 100.");
        RuleFor(x => x.MeasurementMethod).MaximumLength(500);
        RuleFor(x => x.Direction)
            .Must(d => d is null || d.Trim().Equals("Higher", StringComparison.OrdinalIgnoreCase) || d.Trim().Equals("Lower", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Direction must be Higher or Lower.");
    }
}

public class KraInputValidator : AbstractValidator<KraInput>
{
    public KraInputValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.PerformanceMeasure).MaximumLength(500);
        RuleFor(x => x.EndDate)
            .Must((goal, end) => GoalOptions.DatesInOrder(goal.StartDate, end))
            .WithMessage(GoalOptions.DateOrder);
        RuleFor(x => x.Category)
            .Must(c => GoalOptions.Categories.Contains(c))
            .WithMessage("Focus area must be one of: Objective, Behaviour, Innovative, PersonalDevelopment.");
        RuleForEach(x => x.Kpis)
            .Cascade(CascadeMode.Stop)
            .NotNull()
            .SetValidator(new KpiInputValidator());
    }
}

public class SaveGoalPlanValidator : AbstractValidator<SaveGoalPlanRequest>
{
    public SaveGoalPlanValidator()
    {
        RuleFor(x => x.Kras)
            .NotNull() // empty is valid: it deletes the last KRA of a saved draft
            .DependentRules(() =>
            {
                RuleForEach(x => x.Kras)
                    .Cascade(CascadeMode.Stop)
                    .NotNull()
                    .SetValidator(new KraInputValidator());
            });
    }
}

public class ReviewGoalPlanValidator : AbstractValidator<ReviewGoalPlanRequest>
{
    public ReviewGoalPlanValidator()
    {
        RuleFor(x => x.Decision)
            .Must(d => d is "Approved" or "ChangesRequested")
            .WithMessage("Decision must be either 'Approved' or 'ChangesRequested'.");

        // Feedback belongs to a KRA: asking for changes needs at least one KRA comment.
        RuleFor(x => x.KraComments)
            .Must(comments => comments is not null && comments.Any(c => !string.IsNullOrWhiteSpace(c.Comment)))
            .When(x => x.Decision == "ChangesRequested")
            .WithMessage("Comment on at least one goal when requesting changes.");
        RuleFor(x => x.Comment).MaximumLength(2000);
        RuleFor(x => x.KraComments).Must(comments => comments is null || comments.Count <= 20)
            .WithMessage("Too many goal comments.");
        RuleForEach(x => x.KraComments).ChildRules(c => c.RuleFor(k => k.Comment).MaximumLength(1000));
    }
}
