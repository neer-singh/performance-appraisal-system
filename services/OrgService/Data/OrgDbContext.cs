using Microsoft.EntityFrameworkCore;

using OrgService.Domain;

namespace OrgService.Data;

public class OrgDbContext(DbContextOptions<OrgDbContext> options) : DbContext(options)
{
    public DbSet<Department> Departments => Set<Department>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<AccessRequest> AccessRequests => Set<AccessRequest>();
    public DbSet<AppraisalCycle> AppraisalCycles => Set<AppraisalCycle>();
    public DbSet<CycleEmployeeSnapshot> CycleEmployeeSnapshots => Set<CycleEmployeeSnapshot>();
    public DbSet<CycleEvent> CycleEvents => Set<CycleEvent>();
    public DbSet<UserPermission> UserPermissions => Set<UserPermission>();
    public DbSet<AuthSession> AuthSessions => Set<AuthSession>();
    public DbSet<DirectorySyncRun> DirectorySyncRuns => Set<DirectorySyncRun>();
    public DbSet<LookupOption> LookupOptions => Set<LookupOption>();
    public DbSet<EmployeeSkill> EmployeeSkills => Set<EmployeeSkill>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Department>(e =>
        {
            e.ToTable("departments");
            e.HasKey(x => x.Id);
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.Code).HasMaxLength(32).IsRequired();
            e.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<Employee>(e =>
        {
            e.ToTable("employees");
            e.HasKey(x => x.Id);
            e.Property(x => x.EmployeeCode).HasMaxLength(32).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Email).HasMaxLength(200).IsRequired();
            e.Property(x => x.Designation).HasMaxLength(120).IsRequired();
            e.Property(x => x.Role).HasMaxLength(32).IsRequired();
            e.Property(x => x.Responsibility).HasMaxLength(80).IsRequired();
            e.Property(x => x.KeyResponsibilities).HasMaxLength(2000).IsRequired();
            e.HasIndex(x => x.EmployeeCode).IsUnique();
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.EntraObjectId).HasMaxLength(64);
            e.Property(x => x.DirectorySource).HasMaxLength(16).IsRequired();
            e.HasIndex(x => x.EntraObjectId).IsUnique().HasFilter("\"EntraObjectId\" IS NOT NULL");
            e.HasOne(x => x.Department).WithMany(d => d.Employees).HasForeignKey(x => x.DepartmentId);
        });

        modelBuilder.Entity<DirectorySyncRun>(e =>
        {
            e.ToTable("directory_sync_runs");
            e.HasKey(x => x.Id);
            e.Property(x => x.Mode).HasMaxLength(16).IsRequired();
            e.Property(x => x.Status).HasMaxLength(16).IsRequired();
            e.Property(x => x.Error).HasMaxLength(1000);
            e.HasIndex(x => x.StartedAtUtc);
        });

        modelBuilder.Entity<AccessRequest>(e =>
        {
            e.ToTable("access_requests");
            e.HasKey(x => x.Id);
            e.Property(x => x.Email).HasMaxLength(200).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.RequestedRole).HasMaxLength(32).IsRequired();
            e.Property(x => x.Reason).HasMaxLength(500).IsRequired();
            e.Property(x => x.Status).HasMaxLength(32).IsRequired();
            e.Property(x => x.AssignedRole).HasMaxLength(32);
            e.Property(x => x.DecisionNote).HasMaxLength(500);
            e.HasIndex(x => new { x.Email, x.SubmittedAtUtc });
            e.HasIndex(x => new { x.Status, x.SubmittedAtUtc });
        });

        modelBuilder.Entity<CycleEvent>().ToTable("cycle_events");

        modelBuilder.Entity<UserPermission>(e =>
        {
            e.ToTable("user_permissions");
            e.HasKey(x => new { x.EmployeeId, x.Key });
            e.Property(x => x.Key).HasMaxLength(64);
        });

        modelBuilder.Entity<LookupOption>(e =>
        {
            e.ToTable("lookup_options");
            e.HasKey(x => x.Id);
            e.Property(x => x.Kind).HasMaxLength(20).IsRequired();
            e.Property(x => x.Name).HasMaxLength(80).IsRequired();
            e.HasIndex(x => new { x.Kind, x.Name }).IsUnique();
        });

        modelBuilder.Entity<EmployeeSkill>(e =>
        {
            e.ToTable("employee_skills");
            e.HasKey(x => x.Id);
            e.Property(x => x.SkillName).HasMaxLength(60).IsRequired();
            e.Property(x => x.Years).HasPrecision(4, 1);
            e.HasIndex(x => new { x.EmployeeId, x.SkillName }).IsUnique();
        });

        modelBuilder.Entity<AppraisalCycle>(e =>
        {
            e.ToTable("appraisal_cycles");
            e.HasKey(x => x.Id);
            e.Property(x => x.Name).HasMaxLength(160).IsRequired();
            e.Property(x => x.FiscalYear).HasMaxLength(32).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
            e.Property(x => x.CycleType).HasMaxLength(16).IsRequired();
            e.Property(x => x.ReviewPeriodStart);
            e.Property(x => x.ReviewPeriodEnd);
            e.Property(x => x.DeleteReason).HasMaxLength(500);
            e.HasQueryFilter(x => x.DeletedAtUtc == null); // soft delete
        });

        modelBuilder.Entity<CycleEmployeeSnapshot>(e =>
        {
            e.ToTable("cycle_employee_snapshots");
            e.HasKey(x => x.Id);
            e.Property(x => x.DepartmentName).HasMaxLength(120).IsRequired();
            e.Property(x => x.Designation).HasMaxLength(120).IsRequired();
            e.HasIndex(x => new { x.CycleId, x.EmployeeId }).IsUnique();
            e.HasOne(x => x.Cycle).WithMany(c => c.Snapshots).HasForeignKey(x => x.CycleId);
        });

        modelBuilder.Entity<AuthSession>(e =>
        {
            e.ToTable("auth_sessions");
            e.HasKey(x => x.Id);
            e.Property(x => x.Email).HasMaxLength(200).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Role).HasMaxLength(32).IsRequired();
            e.Property(x => x.RefreshTokenHash).HasMaxLength(64).IsRequired();
            e.Property(x => x.RevocationReason).HasMaxLength(100);
            e.Property(x => x.ReplacedByHash).HasMaxLength(64);
            e.HasIndex(x => x.RefreshTokenHash).IsUnique();
            e.HasIndex(x => new { x.FamilyId, x.RevokedAtUtc });
            e.HasIndex(x => new { x.UserId, x.RevokedAtUtc });
        });
    }
}
