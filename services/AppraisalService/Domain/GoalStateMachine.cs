namespace AppraisalService.Domain;

public static class GoalStateMachine
{
    public static bool CanEmployeeEdit(GoalPlanStatus status) =>
        status is GoalPlanStatus.Draft or GoalPlanStatus.ChangesRequested;

    public static bool CanSubmit(GoalPlanStatus status) =>
        status is GoalPlanStatus.Draft or GoalPlanStatus.ChangesRequested;

    public static bool CanManagerReview(GoalPlanStatus status) =>
        status == GoalPlanStatus.Submitted;

    public static bool CanHrLock(GoalPlanStatus status) =>
        status == GoalPlanStatus.Approved;

    public static bool CanHrUnlock(GoalPlanStatus status) =>
        status is GoalPlanStatus.Approved or GoalPlanStatus.Locked;

    public static IReadOnlyList<string> ValidateForSubmit(
        IReadOnlyCollection<Kra> kras,
        int minKras = 1,
        int maxKras = 8)
    {
        var errors = new List<string>();

        if (kras.Count < minKras)
        {
            errors.Add($"At least {minKras} KRA is required before submission.");
        }

        if (kras.Count > maxKras)
        {
            errors.Add($"At most {maxKras} KRAs are allowed in this cycle.");
        }

        foreach (Kra kra in kras)
        {
            if (string.IsNullOrWhiteSpace(kra.Title))
            {
                errors.Add("Every KRA must have a title.");
            }

            if (kra.Weightage <= 0m || kra.Weightage > 100m)
            {
                errors.Add($"KRA '{kra.Title}' weightage must be > 0% and <= 100%.");
            }

            if (kra.Kpis.Count == 0)
            {
                errors.Add($"KRA '{kra.Title}' must contain at least 1 measurable KPI.");
            }
        }

        decimal totalWeightage = Math.Round(kras.Sum(k => k.Weightage), 2, MidpointRounding.AwayFromZero);
        if (totalWeightage != 100.00m)
        {
            errors.Add($"Total KRA weightage must equal 100.00% before submission (currently {totalWeightage:0.00}%).");
        }

        return errors;
    }
}
