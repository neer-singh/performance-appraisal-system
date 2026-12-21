namespace AppraisalService.Contracts;

public record KpiActualInput(Guid KpiId, string ActualValue);
public record KpiActualDto(Guid KpiId, string ActualValue);
public record GoalSelfRatingInput(Guid KraId, string AchievementSummary, int Score, List<KpiActualInput>? KpiActuals = null);
public record SaveSelfAppraisalRequest(List<GoalSelfRatingInput> Ratings, List<CompetencyRatingInput>? CompetencyRatings = null);
public record ManagerKraRatingInput(Guid KraId, int Score, string? Comment);
public record CompetencyRatingInput(Guid CompetencyItemId, int Score, string? Comment);
public record SubmitManagerReviewRequest(
    List<ManagerKraRatingInput> KraRatings,
    List<CompetencyRatingInput> CompetencyRatings,
    string? Strengths,
    string? GrowthAreas,
    string? PrivateNote,
    string? OverallRating = null,
    string? OverallComments = null,
    string? DevelopmentPlan = null,
    string? GoalComments = null);
public record CompetencyItemInput(string Name, string Description, string BehavioralAnchors, int SortOrder);
public record SaveCompetencyFrameworkRequest(
    string Name,
    string? Role,
    Guid? DepartmentId,
    bool IsActive,
    List<CompetencyItemInput> Items);
public record GoalSelfRatingDto(Guid KraId, string AchievementSummary, int Score, List<KpiActualDto>? KpiActuals = null);
public record ManagerKraRatingDto(Guid KraId, Guid ReviewerId, string Level, int Score, string? Comment);
public record CompetencyRatingDto(Guid CompetencyItemId, Guid ReviewerId, string Level, int Score, string? Comment);
public record CompetencyItemDto(Guid Id, string Name, string Description, string BehavioralAnchors, int SortOrder);
public record CompetencyFrameworkDto(Guid Id, string Name, string? Role, Guid? DepartmentId, bool IsActive, List<CompetencyItemDto> Items);
public record AppraisalReviewDto(
    Guid Id,
    Guid CycleId,
    Guid EmployeeId,
    Guid GoalPlanId,
    string Status,
    DateTime? SelfSubmittedAtUtc,
    DateTime? L1SubmittedAtUtc,
    DateTime? L2SubmittedAtUtc,
    DateTime? CalibratedAtUtc,
    decimal? KraCompositeScore,
    decimal? CompetencyCompositeScore,
    decimal? CompositeScore,
    string? L1Strengths,
    string? L1GrowthAreas,
    string? L2Strengths,
    string? L2GrowthAreas,
    decimal KraWeightPercent,
    decimal CompetencyWeightPercent,
    List<GoalSelfRatingDto> SelfRatings,
    List<ManagerKraRatingDto> ManagerKraRatings,
    List<CompetencyRatingDto> CompetencyRatings,
    string? OverallRating = null,
    string? OverallComments = null,
    string? DevelopmentPlan = null,
    DateTime? EmployeeSignedAtUtc = null,
    DateTime? ManagerSignedAtUtc = null,
    string? ReturnReason = null,
    string? ReturnedByName = null,
    string? SelfSkippedReason = null,
    string? GoalComments = null);

public static class ReviewOptions
{
    public static readonly string[] OverallRatings =
        ["Outstanding", "Exceeds Expectations", "Meets Expectations", "Needs Improvement", "Unsatisfactory"];
}

public record L2PrivateNoteDto(Guid Id, Guid AuthorId, string Note, DateTime CreatedAtUtc);
