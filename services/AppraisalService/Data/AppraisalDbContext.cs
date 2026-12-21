using AppraisalService.Domain;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Data;

public class AppraisalDbContext(DbContextOptions<AppraisalDbContext> options) : DbContext(options)
{
    public DbSet<GoalPlan> GoalPlans => Set<GoalPlan>();
    public DbSet<Kra> Kras => Set<Kra>();
    public DbSet<Kpi> Kpis => Set<Kpi>();
    public DbSet<KraReview> KraReviews => Set<KraReview>();
    public DbSet<KraFeedback> KraFeedback => Set<KraFeedback>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<AppraisalReview> AppraisalReviews => Set<AppraisalReview>();
    public DbSet<IdpPlan> IdpPlans => Set<IdpPlan>();
    public DbSet<GoalSelfRating> GoalSelfRatings => Set<GoalSelfRating>();
    public DbSet<KpiActual> KpiActuals => Set<KpiActual>();
    public DbSet<CompetencyFramework> CompetencyFrameworks => Set<CompetencyFramework>();
    public DbSet<CompetencyItem> CompetencyItems => Set<CompetencyItem>();
    public DbSet<ManagerKraRating> ManagerKraRatings => Set<ManagerKraRating>();
    public DbSet<CompetencyRating> CompetencyRatings => Set<CompetencyRating>();
    public DbSet<L2PrivateNote> L2PrivateNotes => Set<L2PrivateNote>();
    public DbSet<FeedbackRequest> FeedbackRequests => Set<FeedbackRequest>();
    public DbSet<CalibrationSession> CalibrationSessions => Set<CalibrationSession>();
    public DbSet<CalibrationAdjustment> CalibrationAdjustments => Set<CalibrationAdjustment>();
    public DbSet<CalibrationAuditEntry> CalibrationAuditEntries => Set<CalibrationAuditEntry>();
    public DbSet<CompensationRecommendation> CompensationRecommendations => Set<CompensationRecommendation>();
    public DbSet<PipPlan> PipPlans => Set<PipPlan>();
    public DbSet<PipMilestone> PipMilestones => Set<PipMilestone>();
    public DbSet<DeletedRecord> DeletedRecords => Set<DeletedRecord>();
    public DbSet<PipCheckIn> PipCheckIns => Set<PipCheckIn>();
    public DbSet<PipAuditEntry> PipAuditEntries => Set<PipAuditEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<DeletedRecord>(e =>
        {
            e.ToTable("deleted_records");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Kind).HasMaxLength(32);
            e.Property(x => x.Label).HasMaxLength(400);
            e.Property(x => x.Reason).HasMaxLength(500);
            e.Property(x => x.DeletedByName).HasMaxLength(200);
            e.HasIndex(x => x.CycleId);
        });
        modelBuilder.Entity<IdpPlan>(e =>
        {
            e.ToTable("idp_plans");
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.CycleId, x.EmployeeId }).IsUnique();
            e.Property(x => x.ShortTermGoals).HasMaxLength(4000).IsRequired();
            e.Property(x => x.LongTermGoals).HasMaxLength(4000).IsRequired();
            e.Property(x => x.Strengths).HasMaxLength(4000).IsRequired();
            e.Property(x => x.AreasForImprovement).HasMaxLength(4000).IsRequired();
            e.Property(x => x.DevelopmentActivities).HasMaxLength(4000).IsRequired();
            e.Property(x => x.SupportNeeded).HasMaxLength(4000).IsRequired();
            e.Property(x => x.ProgressTracking).HasMaxLength(4000).IsRequired();
            e.Property(x => x.ManagerNote).HasMaxLength(2000);
        });
        // MassTransit transactional outbox/inbox tables (events commit atomically with state changes).
        modelBuilder.AddInboxStateEntity();
        modelBuilder.AddOutboxMessageEntity();
        modelBuilder.AddOutboxStateEntity();

        modelBuilder.Entity<GoalPlan>(e =>
        {
            e.ToTable("goal_plans");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property<uint>("xmin").HasColumnName("xmin").HasColumnType("xid").ValueGeneratedOnAddOrUpdate().IsConcurrencyToken(); // Postgres row version: concurrent saves get 409.
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.HasIndex(x => new { x.CycleId, x.EmployeeId }).IsUnique();
            e.HasMany(x => x.Kras).WithOne(k => k.GoalPlan).HasForeignKey(k => k.GoalPlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.Reviews).WithOne(r => r.GoalPlan).HasForeignKey(r => r.GoalPlanId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Kra>(e =>
        {
            e.ToTable("kras");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Title).HasMaxLength(200).IsRequired();
            e.Property(x => x.Description).HasMaxLength(2000);
            e.Property(x => x.Weightage).HasPrecision(5, 2);
            e.Property(x => x.Category).HasMaxLength(30).IsRequired();
            e.Property(x => x.PerformanceMeasure).HasMaxLength(500).IsRequired();
            e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.Property(x => x.ManagerRating);
            e.Property(x => x.EditRequestStatus).HasMaxLength(20).IsRequired();
            e.Property(x => x.EditRequestReason).HasMaxLength(1000);
            e.HasMany(x => x.Kpis).WithOne(k => k.Kra).HasForeignKey(k => k.KraId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Kpi>(e =>
        {
            e.ToTable("kpis");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.MetricName).HasMaxLength(200).IsRequired();
            e.Property(x => x.TargetValue).HasMaxLength(120).IsRequired();
            e.Property(x => x.Unit).HasMaxLength(40).IsRequired();
            e.Property(x => x.MeasurementMethod).HasMaxLength(500);
            e.Property(x => x.Direction).HasMaxLength(10).IsRequired().HasDefaultValue("Higher");
        });

        modelBuilder.Entity<KraReview>(e =>
        {
            e.ToTable("kra_reviews");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.ReviewerName).HasMaxLength(150).IsRequired();
            e.Property(x => x.ReviewerRole).HasMaxLength(32).IsRequired();
            e.Property(x => x.Decision).HasMaxLength(32).IsRequired();
            e.Property(x => x.Comment).HasMaxLength(2000);
            e.HasMany(x => x.KraComments).WithOne(x => x.KraReview).HasForeignKey(x => x.KraReviewId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<KraFeedback>(e =>
        {
            e.ToTable("kra_feedback");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.KraTitle).HasMaxLength(200).IsRequired();
            e.Property(x => x.Comment).HasMaxLength(1000).IsRequired();
        });

        modelBuilder.Entity<AuditLog>(e =>
        {
            e.ToTable("audit_logs");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.ActorRole).HasMaxLength(32).IsRequired();
            e.Property(x => x.Action).HasMaxLength(64).IsRequired();
            e.Property(x => x.EntityType).HasMaxLength(64).IsRequired();
            e.Property(x => x.Reason).HasMaxLength(1000);
            e.Property(x => x.CorrelationId).HasMaxLength(128);
            e.HasIndex(x => new { x.CycleId, x.EmployeeId, x.CreatedAtUtc });
        });

        modelBuilder.Entity<AppraisalReview>(e =>
        {
            e.ToTable("appraisal_reviews");
            e.HasKey(x => x.Id);
            e.Property<uint>("xmin").HasColumnName("xmin").HasColumnType("xid").ValueGeneratedOnAddOrUpdate().IsConcurrencyToken(); // Postgres row version: concurrent saves get 409.
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.Property(x => x.KraCompositeScore).HasPrecision(5, 2);
            e.Property(x => x.CompetencyCompositeScore).HasPrecision(5, 2);
            e.Property(x => x.CompositeScore).HasPrecision(5, 2);
            e.Property(x => x.L1Strengths).HasMaxLength(4000);
            e.Property(x => x.L1GrowthAreas).HasMaxLength(4000);
            e.Property(x => x.OverallRating).HasMaxLength(30);
            e.Property(x => x.OverallComments).HasMaxLength(2000);
            e.Property(x => x.DevelopmentPlan).HasMaxLength(2000);
            e.Property(x => x.L2Strengths).HasMaxLength(4000);
            e.Property(x => x.L2GrowthAreas).HasMaxLength(4000);
            e.HasIndex(x => new { x.CycleId, x.EmployeeId }).IsUnique();
            e.HasOne<GoalPlan>().WithMany().HasForeignKey(x => x.GoalPlanId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.GoalSelfRatings).WithOne(x => x.AppraisalReview).HasForeignKey(x => x.AppraisalReviewId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.ManagerKraRatings).WithOne(x => x.AppraisalReview).HasForeignKey(x => x.AppraisalReviewId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.CompetencyRatings).WithOne(x => x.AppraisalReview).HasForeignKey(x => x.AppraisalReviewId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.L2PrivateNotes).WithOne(x => x.AppraisalReview).HasForeignKey(x => x.AppraisalReviewId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<GoalSelfRating>(e =>
        {
            e.ToTable("goal_self_ratings");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.AchievementSummary).HasMaxLength(4000).IsRequired();
            e.Property(x => x.EvidenceLinks).HasMaxLength(4000);
            e.HasIndex(x => new { x.AppraisalReviewId, x.KraId }).IsUnique();
            e.HasOne(x => x.Kra).WithMany().HasForeignKey(x => x.KraId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.KpiActuals).WithOne(x => x.GoalSelfRating).HasForeignKey(x => x.GoalSelfRatingId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<KpiActual>(e =>
        {
            e.ToTable("kpi_actuals");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.ActualValue).HasMaxLength(120).IsRequired();
            e.HasIndex(x => new { x.GoalSelfRatingId, x.KpiId }).IsUnique();
        });

        modelBuilder.Entity<CompetencyFramework>(e =>
        {
            e.ToTable("competency_frameworks");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(160).IsRequired();
            e.Property(x => x.Role).HasMaxLength(64);
            e.HasIndex(x => new { x.Role, x.DepartmentId, x.IsActive });
            e.HasMany(x => x.Items).WithOne(x => x.CompetencyFramework).HasForeignKey(x => x.CompetencyFrameworkId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CompetencyItem>(e =>
        {
            e.ToTable("competency_items");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(160).IsRequired();
            e.Property(x => x.Description).HasMaxLength(2000);
            e.Property(x => x.BehavioralAnchors).HasMaxLength(4000);
        });

        modelBuilder.Entity<ManagerKraRating>(e =>
        {
            e.ToTable("manager_kra_ratings");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Level).HasConversion<string>().HasMaxLength(8);
            e.Property(x => x.Comment).HasMaxLength(2000);
            e.HasIndex(x => new { x.AppraisalReviewId, x.KraId, x.Level }).IsUnique();
            e.HasOne(x => x.Kra).WithMany().HasForeignKey(x => x.KraId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CompetencyRating>(e =>
        {
            e.ToTable("competency_ratings");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Level).HasConversion<string>().HasMaxLength(8);
            e.Property(x => x.Comment).HasMaxLength(2000);
            e.HasIndex(x => new { x.AppraisalReviewId, x.CompetencyItemId, x.Level }).IsUnique();
            e.HasOne(x => x.CompetencyItem).WithMany().HasForeignKey(x => x.CompetencyItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<L2PrivateNote>(e =>
        {
            e.ToTable("l2_private_notes");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Note).HasMaxLength(4000).IsRequired();
        });

        modelBuilder.Entity<FeedbackRequest>(e =>
        {
            e.ToTable("feedback_requests");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Note).HasMaxLength(1000);
            e.Property(x => x.Comment).HasMaxLength(2000);
            e.Property(x => x.SubmittedAtUtc).IsConcurrencyToken(); // one submission per request
            e.HasIndex(x => new { x.CycleId, x.EmployeeId, x.ProviderId }).IsUnique();
            e.HasIndex(x => new { x.CycleId, x.ProviderId });
        });
        modelBuilder.Entity<CalibrationSession>(e =>
        {
            e.ToTable("calibration_sessions");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(160).IsRequired();
        });
        modelBuilder.Entity<CalibrationAdjustment>(e =>
        {
            e.ToTable("calibration_adjustments");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Reason).HasMaxLength(1000).IsRequired();
            e.HasIndex(x => new { x.SessionId, x.EmployeeId });
        });
        modelBuilder.Entity<CalibrationAuditEntry>(e =>
        {
            e.ToTable("calibration_audit_entries");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Action).HasMaxLength(64).IsRequired();
            e.Property(x => x.BeforeJson).HasMaxLength(2000).IsRequired();
            e.Property(x => x.AfterJson).HasMaxLength(2000).IsRequired();
            e.Property(x => x.Reason).HasMaxLength(1000).IsRequired();
            e.HasIndex(x => new { x.SessionId, x.EmployeeId, x.CreatedAtUtc });
        });
        modelBuilder.Entity<CompensationRecommendation>(e =>
        {
            e.ToTable("compensation_recommendations");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.IncrementPercent).HasPrecision(5, 2);
            e.Property(x => x.Reason).HasMaxLength(1000).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.HasIndex(x => new { x.CycleId, x.EmployeeId }).IsUnique();
        });
        modelBuilder.Entity<PipPlan>(e =>
        {
            e.ToTable("pip_plans");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Goal).HasMaxLength(1000).IsRequired();
            e.Property(x => x.SuccessCriteria).HasMaxLength(4000).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.Property(x => x.EmployeeAcknowledgement).HasMaxLength(2000);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.HasIndex(x => new { x.CycleId, x.EmployeeId, x.Status });
            e.HasMany(x => x.Milestones).WithOne(x => x.PipPlan)
                .HasForeignKey(x => x.PipPlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.AuditEntries).WithOne().HasForeignKey(x => x.PipPlanId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<PipMilestone>(e =>
        {
            e.ToTable("pip_milestones");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Objective).HasMaxLength(1000).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.HasIndex(x => new { x.PipPlanId, x.DayNumber }).IsUnique();
        });
        modelBuilder.Entity<PipCheckIn>(e =>
        {
            e.ToTable("pip_checkins");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Note).HasMaxLength(4000).IsRequired();
            e.HasOne<PipPlan>().WithMany().HasForeignKey(x => x.PipPlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<PipMilestone>().WithMany().HasForeignKey(x => x.PipMilestoneId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => new { x.PipPlanId, x.CreatedAtUtc });
        });
        modelBuilder.Entity<PipAuditEntry>(e =>
        {
            e.ToTable("pip_audit_entries");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Action).HasMaxLength(64).IsRequired();
            e.Property(x => x.BeforeJson).HasColumnType("text").IsRequired();
            e.Property(x => x.AfterJson).HasColumnType("text").IsRequired();
            e.HasIndex(x => new { x.PipPlanId, x.CreatedAtUtc });
        });
    }
}
