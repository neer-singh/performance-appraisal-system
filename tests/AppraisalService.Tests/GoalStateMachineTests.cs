using AppraisalService.Contracts;
using AppraisalService.Domain;
using AppraisalService.Validators;

using FluentAssertions;

namespace AppraisalService.Tests;

public class GoalStateMachineTests
{
    private static Kra MakeKra(string title, decimal weight, int kpiCount = 1)
    {
        var kra = new Kra { Id = Guid.NewGuid(), Title = title, Weightage = weight };
        for (int i = 0; i < kpiCount; i++)
        {
            kra.Kpis.Add(new Kpi { Id = Guid.NewGuid(), MetricName = $"Metric {i}", TargetValue = "100", Unit = "%" });
        }
        return kra;
    }

    [Fact]
    public void ValidateForSubmit_ShouldIgnoreWeightage()
    {
        var kras = new List<Kra> { MakeKra("Goal 1", 60.00m), MakeKra("Goal 2", 25.00m) };
        IReadOnlyList<string> errors = GoalStateMachine.ValidateForSubmit(kras);
        errors.Should().BeEmpty();
    }

    [Fact]
    public void ValidateForSubmit_ShouldPass_WithDecimal100Percent()
    {
        var kras = new List<Kra>
        {
            MakeKra("Goal 1", 33.33m),
            MakeKra("Goal 2", 33.33m),
            MakeKra("Goal 3", 33.34m)
        };
        IReadOnlyList<string> errors = GoalStateMachine.ValidateForSubmit(kras);
        errors.Should().BeEmpty();
    }

    [Fact]
    public void ValidateForSubmit_ShouldPass_WhenGoalHasNoMeasures()
    {
        var kras = new List<Kra> { MakeKra("Goal 1", 100.00m, kpiCount: 0) };
        GoalStateMachine.ValidateForSubmit(kras).Should().BeEmpty();
    }

    [Fact]
    public void ValidateForSubmit_ShouldFail_WhenCategoryIsUnknown()
    {
        Kra kra = MakeKra("Goal 1", 100.00m, kpiCount: 0);
        kra.Category = "Other";
        GoalStateMachine.ValidateForSubmit([kra]).Should().Contain(e => e.Contains("needs a category"));
    }

    [Fact]
    public void StateTransitions_ShouldEnforceLifecycleRules()
    {
        GoalStateMachine.CanEmployeeEdit(GoalPlanStatus.Draft).Should().BeTrue();
        GoalStateMachine.CanEmployeeEdit(GoalPlanStatus.ChangesRequested).Should().BeTrue();
        GoalStateMachine.CanEmployeeEdit(GoalPlanStatus.Submitted).Should().BeFalse();
        GoalStateMachine.CanEmployeeEdit(GoalPlanStatus.Approved).Should().BeFalse();
        GoalStateMachine.CanEmployeeEdit(GoalPlanStatus.Locked).Should().BeFalse();

        GoalStateMachine.CanManagerReview(GoalPlanStatus.Submitted).Should().BeTrue();
        GoalStateMachine.CanManagerReview(GoalPlanStatus.Draft).Should().BeFalse();

        GoalStateMachine.CanHrUnlock(GoalPlanStatus.Approved).Should().BeTrue();
        GoalStateMachine.CanHrUnlock(GoalPlanStatus.Locked).Should().BeTrue();
        GoalStateMachine.CanHrUnlock(GoalPlanStatus.Draft).Should().BeFalse();
    }

    [Fact]
    public void SaveGoalPlanValidator_RejectsNullKraCollectionsAndItemsWithoutThrowing()
    {
        var validator = new SaveGoalPlanValidator();

        validator.Validate(new SaveGoalPlanRequest(null!)).IsValid.Should().BeFalse();
        validator.Validate(new SaveGoalPlanRequest([null!])).IsValid.Should().BeFalse();
    }
}
