using AppraisalService.Contracts;

namespace AppraisalService.Tests;

internal static class PipSteps
{
    public static List<PipStepInput> Of(params string[] objectives) =>
        [.. objectives.Select((text, i) => new PipStepInput(text, new DateOnly(2026, 11, 1).AddMonths(i), new DateOnly(2026, 11, 30).AddMonths(i)))];
}
