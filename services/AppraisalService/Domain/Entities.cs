namespace AppraisalService.Domain;

public enum GoalPlanStatus
{
    Draft = 0,
    Submitted = 1,
    ChangesRequested = 2,
    Approved = 3,
    Locked = 4
}

public class GoalPlan
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public GoalPlanStatus Status { get; set; } = GoalPlanStatus.Draft;
    public DateTime? SubmittedAtUtc { get; set; }
    public DateTime? ApprovedAtUtc { get; set; }
    public Guid? ApprovedBy { get; set; }
    public DateTime? LockedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Kra> Kras { get; set; } = [];
    public ICollection<KraReview> Reviews { get; set; } = [];
}

public class Kra
{
    public Guid Id { get; set; }
    public Guid GoalPlanId { get; set; }
    public GoalPlan? GoalPlan { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Weightage { get; set; }
    /// <summary>Objective, Behaviour, Innovative or PersonalDevelopment.</summary>
    public string Category { get; set; } = "Objective";
    /// <summary>How success is measured (the goal's KPI, Key Performance Indicator); optional.</summary>
    public string PerformanceMeasure { get; set; } = string.Empty;
    /// <summary>NotStarted, InProgress, Completed or Closed; moves forward only for the employee, Closed is the manager's.</summary>
    public string Status { get; set; } = "NotStarted";
    /// <summary>Manager rating 1 to 5, given only after the goal is Completed.</summary>
    public int? ManagerRating { get; set; }
    /// <summary>None, Requested or Approved: the employee asks to change an approved goal; the manager approves.</summary>
    public string EditRequestStatus { get; set; } = "None";
    public string? EditRequestReason { get; set; }
    public int SortOrder { get; set; }
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    /// <summary>When the goal was marked Completed.</summary>
    public DateTime? DoneAtUtc { get; set; }
    /// <summary>When the manager or an Admin marked the goal Closed.</summary>
    public DateTime? ClosedAtUtc { get; set; }

    public ICollection<Kpi> Kpis { get; set; } = [];
}

public class Kpi
{
    public Guid Id { get; set; }
    public Guid KraId { get; set; }
    public Kra? Kra { get; set; }
    public string MetricName { get; set; } = string.Empty;
    public string TargetValue { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public string MeasurementMethod { get; set; } = string.Empty;
    /// <summary>"Higher" or "Lower": which way the number should move to meet the target.</summary>
    public string Direction { get; set; } = "Higher";
    public int SortOrder { get; set; }
}

public class KraReview
{
    public Guid Id { get; set; }
    public Guid GoalPlanId { get; set; }
    public GoalPlan? GoalPlan { get; set; }
    public Guid ReviewerId { get; set; }
    public string ReviewerName { get; set; } = string.Empty;
    public string ReviewerRole { get; set; } = string.Empty;
    public string Decision { get; set; } = string.Empty; // Approved | ChangesRequested | Unlocked | Locked
    public string? Comment { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public List<KraFeedback> KraComments { get; set; } = [];
}

/// <summary>
/// A manager's comment on one KRA. Saving a goal plan rebuilds its KRAs, so the KRA is remembered by id and
/// by title; the id is not a foreign key.
/// </summary>
public class KraFeedback
{
    public Guid Id { get; set; }
    public Guid KraReviewId { get; set; }
    public KraReview? KraReview { get; set; }
    public Guid KraId { get; set; }
    public string KraTitle { get; set; } = string.Empty;
    public string Comment { get; set; } = string.Empty;
}

public class AuditLog
{
    public Guid Id { get; set; }
    public Guid ActorId { get; set; }
    public string ActorRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public string? BeforeJson { get; set; }
    public string? AfterJson { get; set; }
    public string? Reason { get; set; }
    public string CorrelationId { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>An employee's Individual Development Plan for one cycle. Each text holds one point per line.</summary>
public class IdpPlan
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public string ShortTermGoals { get; set; } = string.Empty;
    public string LongTermGoals { get; set; } = string.Empty;
    public string Strengths { get; set; } = string.Empty;
    public string AreasForImprovement { get; set; } = string.Empty;
    public string DevelopmentActivities { get; set; } = string.Empty;
    public string SupportNeeded { get; set; } = string.Empty;
    public string ProgressTracking { get; set; } = string.Empty;
    public string? ManagerNote { get; set; }
    public DateTime? EmployeeSignedAtUtc { get; set; }
    public DateTime? ManagerSignedAtUtc { get; set; }
    public Guid? ManagerSignedById { get; set; }
    /// <summary>Why the manager sent the plan back; cleared when the employee signs again.</summary>
    public string? ReturnReason { get; set; }
    public string? ReturnedByName { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public enum AppraisalReviewStatus
{
    NotStarted = 0,
    SelfDraft = 1,
    SelfSubmitted = 2,
    L1Submitted = 3,
    L2Submitted = 4,
    Calibrated = 5
}

public enum ReviewLevel
{
    Self = 0,
    L1 = 1,
    L2 = 2
}

public class AppraisalReview
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid GoalPlanId { get; set; }
    public AppraisalReviewStatus Status { get; set; } = AppraisalReviewStatus.NotStarted;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? SelfSubmittedAtUtc { get; set; }
    public DateTime? L1SubmittedAtUtc { get; set; }
    public DateTime? L2SubmittedAtUtc { get; set; }
    public DateTime? CalibratedAtUtc { get; set; }
    public decimal? KraCompositeScore { get; set; }
    public decimal? CompetencyCompositeScore { get; set; }
    public decimal? CompositeScore { get; set; }
    public string? L1Strengths { get; set; }
    public string? L1GrowthAreas { get; set; }
    public string? L2Strengths { get; set; }
    public string? L2GrowthAreas { get; set; }
    /// <summary>Why the review was sent back; cleared when it is submitted again.</summary>
    public string? ReturnReason { get; set; }
    public string? ReturnedByName { get; set; }
    /// <summary>The manager's comments on the goals as a whole (section 1 of the review form).</summary>
    public string? GoalComments { get; set; }
    /// <summary>Set when the manager started the review without a self-appraisal.</summary>
    public string? SelfSkippedReason { get; set; }
    /// <summary>Outstanding, Exceeds Expectations, Meets Expectations, Needs Improvement or Unsatisfactory.</summary>
    public string? OverallRating { get; set; }
    public string? OverallComments { get; set; }
    public string? DevelopmentPlan { get; set; }
    public DateTime? EmployeeSignedAtUtc { get; set; }
    public DateTime? ManagerSignedAtUtc { get; set; }
    public Guid? ManagerSignedById { get; set; }
    public ICollection<GoalSelfRating> GoalSelfRatings { get; set; } = [];
    public ICollection<ManagerKraRating> ManagerKraRatings { get; set; } = [];
    public ICollection<CompetencyRating> CompetencyRatings { get; set; } = [];
    public ICollection<L2PrivateNote> L2PrivateNotes { get; set; } = [];
}

public class GoalSelfRating
{
    public Guid Id { get; set; }
    public Guid AppraisalReviewId { get; set; }
    public AppraisalReview? AppraisalReview { get; set; }
    public Guid KraId { get; set; }
    public Kra? Kra { get; set; }
    public string AchievementSummary { get; set; } = string.Empty;
    public string? EvidenceLinks { get; set; }
    public int Score { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public ICollection<KpiActual> KpiActuals { get; set; } = [];
}

/// <summary>What the employee reports as the result for one KPI, in the same unit as the KPI target.</summary>
public class KpiActual
{
    public Guid Id { get; set; }
    public Guid GoalSelfRatingId { get; set; }
    public GoalSelfRating? GoalSelfRating { get; set; }
    public Guid KpiId { get; set; }
    public string ActualValue { get; set; } = string.Empty;
}

public class CompetencyFramework
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Role { get; set; }
    public Guid? DepartmentId { get; set; }
    public bool IsActive { get; set; } = true;
    public ICollection<CompetencyItem> Items { get; set; } = [];
}

public class CompetencyItem
{
    public Guid Id { get; set; }
    public Guid CompetencyFrameworkId { get; set; }
    public CompetencyFramework? CompetencyFramework { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string BehavioralAnchors { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

public class ManagerKraRating
{
    public Guid Id { get; set; }
    public Guid AppraisalReviewId { get; set; }
    public AppraisalReview? AppraisalReview { get; set; }
    public Guid KraId { get; set; }
    public Kra? Kra { get; set; }
    public Guid ReviewerId { get; set; }
    public ReviewLevel Level { get; set; }
    public int Score { get; set; }
    public string? Comment { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class CompetencyRating
{
    public Guid Id { get; set; }
    public Guid AppraisalReviewId { get; set; }
    public AppraisalReview? AppraisalReview { get; set; }
    public Guid CompetencyItemId { get; set; }
    public CompetencyItem? CompetencyItem { get; set; }
    public Guid ReviewerId { get; set; }
    public ReviewLevel Level { get; set; }
    public int Score { get; set; }
    public string? Comment { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class L2PrivateNote
{
    public Guid Id { get; set; }
    public Guid AppraisalReviewId { get; set; }
    public AppraisalReview? AppraisalReview { get; set; }
    public Guid AuthorId { get; set; }
    public string Note { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class FeedbackRequest
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid ProviderId { get; set; }
    public Guid RequestedById { get; set; }
    public string? Note { get; set; }
    public int? Score { get; set; }
    public string? Comment { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? SubmittedAtUtc { get; set; }
}

public class CalibrationSession
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid CreatedById { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class CalibrationAdjustment
{
    public Guid Id { get; set; }
    public Guid SessionId { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public int Rating { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid AdjustedById { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class CalibrationAuditEntry
{
    public Guid Id { get; set; }
    public Guid SessionId { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid ActorId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string BeforeJson { get; set; } = string.Empty;
    public string AfterJson { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public enum CompensationStatus { PendingManager = 0, PendingAdmin = 1, Approved = 2, Rejected = 3 }
public class CompensationRecommendation
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid RecommendedById { get; set; }
    public decimal IncrementPercent { get; set; }
    public bool PromotionRecommended { get; set; }
    public string? NewJobTitle { get; set; }
    public string Reason { get; set; } = string.Empty;
    public CompensationStatus Status { get; set; } = CompensationStatus.PendingManager;
    public Guid? ManagerApproverId { get; set; }
    public Guid? AdminApproverId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public int Version { get; set; }
}

public enum PipStatus { PendingApprovals = 0, Active = 1, Completed = 2, Cancelled = 3 }
public enum PipMilestoneStatus { Pending = 0, InProgress = 1, Completed = 2 }

public class PipPlan
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid CreatedById { get; set; }
    public string Goal { get; set; } = string.Empty;
    public string SuccessCriteria { get; set; } = string.Empty;
    public PipStatus Status { get; set; } = PipStatus.PendingApprovals;
    public DateTime StartedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ActivatedAtUtc { get; set; }
    public DateTime? EmployeeAcknowledgedAtUtc { get; set; }
    public string? EmployeeAcknowledgement { get; set; }
    public Guid? CosignedById { get; set; }
    public DateTime? CosignedAtUtc { get; set; }
    public int Version { get; set; }
    public ICollection<PipMilestone> Milestones { get; set; } = [];
    public ICollection<PipAuditEntry> AuditEntries { get; set; } = [];
}

public class PipMilestone
{
    public Guid Id { get; set; }
    public Guid PipPlanId { get; set; }
    public PipPlan? PipPlan { get; set; }
    /// <summary>Step order (1, 2, 3 …). Plans made earlier use 30, 60 and 90 days after the start.</summary>
    public int DayNumber { get; set; }
    /// <summary>Empty for plans made before steps had their own dates.</summary>
    public DateOnly? StartDate { get; set; }
    public DateTime DueAtUtc { get; set; }
    public string Objective { get; set; } = string.Empty;
    public PipMilestoneStatus Status { get; set; } = PipMilestoneStatus.Pending;
    public DateTime? CompletedAtUtc { get; set; }
    public int Version { get; set; }
}

public class PipCheckIn
{
    public Guid Id { get; set; }
    public Guid PipPlanId { get; set; }
    public Guid? PipMilestoneId { get; set; }
    public Guid AuthorId { get; set; }
    public string Note { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class PipAuditEntry
{
    public Guid Id { get; set; }
    public Guid PipPlanId { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid ActorId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string BeforeJson { get; set; } = string.Empty;
    public string AfterJson { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
