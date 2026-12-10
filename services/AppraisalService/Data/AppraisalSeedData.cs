using AppraisalService.Domain;
using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Data;

public static class AppraisalSeedData
{
    private static readonly Guid ActiveCycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");
    private static readonly Guid L1NirajId = Guid.Parse("22222222-2222-2222-2222-222222222203");
    private static readonly Guid EmpAaravId = Guid.Parse("22222222-2222-2222-2222-222222222205");
    private static readonly Guid EmpPriyaId = Guid.Parse("22222222-2222-2222-2222-222222222206");
    private static readonly Guid EmpRohanId = Guid.Parse("22222222-2222-2222-2222-222222222207");
    private static readonly Guid EmpVikramId = Guid.Parse("22222222-2222-2222-2222-222222222208");

    public static async Task SeedAsync(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (await db.GoalPlans.AnyAsync(ct))
        {
            return;
        }

        // 1. Aarav Mehta -> Submitted (100% weightage, ready for Niraj L1 review)
        var aaravPlan = CreatePlan(
            ActiveCycleId, EmpAaravId, GoalPlanStatus.Submitted,
            submittedAt: DateTime.UtcNow.AddDays(-2),
            kras:
            [
                ("API Platform Reliability & Latency", "Improve core payment and appraisal API availability and tail latency.", 40.00m,
                    [("API Availability SLA", "99.95", "%", "Prometheus uptime monitor"), ("p99 Read Latency", "<180", "ms", "OpenTelemetry trace percentiles")]),
                ("Microservice Event-Driven Migration", "Decouple synchronous notifications into RabbitMQ outbox consumers.", 35.00m,
                    [("Events Migrated", "100", "%", "Architecture checklist & prod metrics"), ("Dead-Letter Zero Incidents", "0", "count", "RabbitMQ DLQ alert count")]),
                ("Engineering Mentorship & Code Quality", "Conduct design reviews and mentor 2 junior engineers.", 25.00m,
                    [("Design Docs Reviewed", "6", "docs", "Confluence / Git PRs"), ("Unit Test Coverage", ">=85", "%", "CI Sonar/Coverlet report")])
            ]);

        // 2. Priya Nair -> Approved (100% weightage, ready for HR Unlock demo)
        var priyaPlan = CreatePlan(
            ActiveCycleId, EmpPriyaId, GoalPlanStatus.Approved,
            submittedAt: DateTime.UtcNow.AddDays(-5),
            approvedAt: DateTime.UtcNow.AddDays(-3),
            approvedBy: L1NirajId,
            kras:
            [
                ("Design System & Accessibility", "Standardize WCAG 2.1 AA compliance across core React components.", 50.00m,
                    [("Lighthouse Accessibility Score", ">=95", "score", "Automated CI audit"), ("Shared Components Shipped", "12", "components", "Storybook/UI catalog")]),
                ("Frontend Performance Optimization", "Reduce bundle size and LCP across dashboard routes.", 50.00m,
                    [("Largest Contentful Paint", "<1.8", "sec", "Real User Monitoring"), ("Initial JS Bundle", "<220", "KB", "Vite build analyzer")])
            ]);
        priyaPlan.Reviews.Add(new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = priyaPlan.Id,
            ReviewerId = L1NirajId,
            ReviewerName = "Niraj Singh",
            ReviewerRole = "L1",
            Decision = "Approved",
            Comment = "Clear measurable targets aligned with Q1 frontend roadmap.",
            CreatedAtUtc = DateTime.UtcNow.AddDays(-3)
        });

        // 3. Rohan Kulkarni -> Draft (80% weightage -> demonstrates sticky 100% guard)
        var rohanPlan = CreatePlan(
            ActiveCycleId, EmpRohanId, GoalPlanStatus.Draft,
            kras:
            [
                ("E2E Playwright Automation Suite", "Automate critical regression journeys before release.", 50.00m,
                    [("Critical Flows Automated", "90", "%", "CI Playwright matrix")]),
                ("Defect Escape Reduction", "Tighten integration test coverage with dev squad.", 30.00m,
                    [("Production Escaped P1 Bugs", "<=2", "bugs", "Jira release dashboard")])
            ]);

        // 4. Vikram Desai -> ChangesRequested (Niraj asked for tighter SLA metrics)
        var vikramPlan = CreatePlan(
            ActiveCycleId, EmpVikramId, GoalPlanStatus.ChangesRequested,
            submittedAt: DateTime.UtcNow.AddDays(-4),
            kras:
            [
                ("Kubernetes Cost & Autoscaling", "Right-size staging and prod cluster nodes.", 60.00m,
                    [("Monthly Cloud Spend Reduction", "18", "%", "Cloud billing report")]),
                ("Zero-Downtime Postgres Upgrades", "Automate backup drills and failover tests.", 30.00m,
                    [("DR Drill Recovery Time", "<15", "mins", "Quarterly game-day log")])
            ]);
        vikramPlan.Reviews.Add(new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = vikramPlan.Id,
            ReviewerId = L1NirajId,
            ReviewerName = "Niraj Singh",
            ReviewerRole = "L1",
            Decision = "ChangesRequested",
            Comment = "Total weightage is 90%. Please add a 10% KRA for security patching & Trivy scan remediation.",
            CreatedAtUtc = DateTime.UtcNow.AddDays(-1)
        });

        await db.GoalPlans.AddRangeAsync([aaravPlan, priyaPlan, rohanPlan, vikramPlan], ct);
        await db.AuditLogs.AddRangeAsync([
            new AuditLog
            {
                Id = Guid.NewGuid(), ActorId = EmpAaravId, ActorRole = "Employee",
                Action = "GoalsSubmitted", EntityType = nameof(GoalPlan), EntityId = aaravPlan.Id,
                CycleId = ActiveCycleId, EmployeeId = EmpAaravId, CorrelationId = "seed-1",
                CreatedAtUtc = DateTime.UtcNow.AddDays(-2)
            },
            new AuditLog
            {
                Id = Guid.NewGuid(), ActorId = L1NirajId, ActorRole = "L1",
                Action = "GoalsApproved", EntityType = nameof(GoalPlan), EntityId = priyaPlan.Id,
                CycleId = ActiveCycleId, EmployeeId = EmpPriyaId, Reason = "Clear measurable targets aligned with Q1 frontend roadmap.",
                CorrelationId = "seed-2", CreatedAtUtc = DateTime.UtcNow.AddDays(-3)
            },
            new AuditLog
            {
                Id = Guid.NewGuid(), ActorId = L1NirajId, ActorRole = "L1",
                Action = "GoalsChangesRequested", EntityType = nameof(GoalPlan), EntityId = vikramPlan.Id,
                CycleId = ActiveCycleId, EmployeeId = EmpVikramId,
                Reason = "Total weightage is 90%. Please add a 10% KRA for security patching & Trivy scan remediation.",
                CorrelationId = "seed-3", CreatedAtUtc = DateTime.UtcNow.AddDays(-1)
            }
        ], ct);

        await db.SaveChangesAsync(ct);
    }

    private static GoalPlan CreatePlan(
        Guid cycleId,
        Guid empId,
        GoalPlanStatus status,
        (string title, string desc, decimal weight, (string metric, string target, string unit, string method)[] kpis)[] kras,
        DateTime? submittedAt = null,
        DateTime? approvedAt = null,
        Guid? approvedBy = null)
    {
        var plan = new GoalPlan
        {
            Id = Guid.NewGuid(),
            CycleId = cycleId,
            EmployeeId = empId,
            Status = status,
            SubmittedAtUtc = submittedAt,
            ApprovedAtUtc = approvedAt,
            ApprovedBy = approvedBy,
            UpdatedAtUtc = DateTime.UtcNow
        };

        var kraOrder = 1;
        foreach (var (title, desc, weight, kpiDefs) in kras)
        {
            var kra = new Kra
            {
                Id = Guid.NewGuid(),
                GoalPlanId = plan.Id,
                Title = title,
                Description = desc,
                Weightage = weight,
                SortOrder = kraOrder++
            };
            var kpiOrder = 1;
            foreach (var (metric, target, unit, method) in kpiDefs)
            {
                kra.Kpis.Add(new Kpi
                {
                    Id = Guid.NewGuid(),
                    KraId = kra.Id,
                    MetricName = metric,
                    TargetValue = target,
                    Unit = unit,
                    MeasurementMethod = method,
                    SortOrder = kpiOrder++
                });
            }
            plan.Kras.Add(kra);
        }

        return plan;
    }
}
