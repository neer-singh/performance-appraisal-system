using AppraisalService.Validators;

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
            errors.Add($"Add at least {minKras} goal(s) before submitting.");
        }

        if (kras.Count > maxKras)
        {
            errors.Add($"At most {maxKras} goals are allowed in this cycle.");
        }

        foreach (Kra kra in kras)
        {
            if (string.IsNullOrWhiteSpace(kra.Title))
            {
                errors.Add("Every goal must have a title.");
            }

            if (!GoalOptions.Categories.Contains(kra.Category))
            {
                errors.Add($"Goal '{kra.Title}' needs a category.");
            }
        }

        return errors;
    }
}
