using AppraisalService.Domain;
using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Data;

public class AppraisalDbContext(DbContextOptions<AppraisalDbContext> options) : DbContext(options)
{
    public DbSet<GoalPlan> GoalPlans => Set<GoalPlan>();
    public DbSet<Kra> Kras => Set<Kra>();
    public DbSet<Kpi> Kpis => Set<Kpi>();
    public DbSet<KraReview> KraReviews => Set<KraReview>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<GoalPlan>(e =>
        {
            e.ToTable("goal_plans");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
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
    }
}
