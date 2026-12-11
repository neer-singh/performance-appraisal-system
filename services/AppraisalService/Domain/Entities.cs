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

    public ICollection<Kra> Kras { get; set; } = new List<Kra>();
    public ICollection<KraReview> Reviews { get; set; } = new List<KraReview>();
}

public class Kra
{
    public Guid Id { get; set; }
    public Guid GoalPlanId { get; set; }
    public GoalPlan? GoalPlan { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Weightage { get; set; }
    public int SortOrder { get; set; }

    public ICollection<Kpi> Kpis { get; set; } = new List<Kpi>();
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
    public ICollection<GoalSelfRating> GoalSelfRatings { get; set; } = new List<GoalSelfRating>();
    public ICollection<ManagerKraRating> ManagerKraRatings { get; set; } = new List<ManagerKraRating>();
    public ICollection<CompetencyRating> CompetencyRatings { get; set; } = new List<CompetencyRating>();
    public ICollection<L2PrivateNote> L2PrivateNotes { get; set; } = new List<L2PrivateNote>();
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
}

public class CompetencyFramework
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Role { get; set; }
    public Guid? DepartmentId { get; set; }
    public bool IsActive { get; set; } = true;
    public ICollection<CompetencyItem> Items { get; set; } = new List<CompetencyItem>();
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

public enum PeerNominationStatus { PendingL1 = 0, Approved = 1, Rejected = 2 }
public class PeerNomination
{
    public Guid Id { get; set; }
    public Guid CycleId { get; set; }
    public Guid EmployeeId { get; set; }
    public Guid NominatedById { get; set; }
    public Guid ReviewerId { get; set; }
    public PeerNominationStatus Status { get; set; } = PeerNominationStatus.PendingL1;
    public Guid? L1ApproverId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? DecidedAtUtc { get; set; }
    public int Version { get; set; }
}

public class PeerFeedbackResponse
{
    public Guid Id { get; set; }
    public Guid PeerNominationId { get; set; }
    public PeerNomination? PeerNomination { get; set; }
    public int Score { get; set; }
    public string Quote { get; set; } = string.Empty;
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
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
    public int Performance { get; set; }
    public int Potential { get; set; }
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
    public ICollection<PipMilestone> Milestones { get; set; } = new List<PipMilestone>();
    public ICollection<PipAuditEntry> AuditEntries { get; set; } = new List<PipAuditEntry>();
}

public class PipMilestone
{
    public Guid Id { get; set; }
    public Guid PipPlanId { get; set; }
    public PipPlan? PipPlan { get; set; }
    public int DayNumber { get; set; }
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
