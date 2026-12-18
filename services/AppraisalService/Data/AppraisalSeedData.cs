using AppraisalService.Domain;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Data;

public static class AppraisalSeedData
{
    private static readonly Guid ActiveCycleId = Guid.Parse("33333333-3333-3333-3333-333333333301");
    private static readonly Guid MgrShrikanthId = Guid.Parse("22222222-2222-2222-2222-222222222202");
    private static readonly Guid MgrSwopnaId = Guid.Parse("22222222-2222-2222-2222-222222222203");
    private static readonly Guid EmpRakeshId = Guid.Parse("22222222-2222-2222-2222-222222222204");
    private static readonly Guid EmpReshmaId = Guid.Parse("22222222-2222-2222-2222-222222222205");

    public static async Task SeedAsync(AppraisalDbContext db, CancellationToken ct = default)
    {
        if (!await db.CompetencyFrameworks.AnyAsync(ct))
        {
            var framework = new CompetencyFramework { Id = Guid.NewGuid(), Name = "AndorTech Core Competencies" };
            (string, string, string)[] competencyItems =
            [
                ("Quality of Work", "Delivers accurate, thorough and reliable work.", "1: Frequent rework; 3: Consistent quality; 5: Sets the standard."),
                ("Productivity", "Gets the right amount of work done on time.", "1: Misses commitments; 3: Meets commitments; 5: Consistently exceeds."),
                ("Communication Skills", "Shares information clearly with colleagues and stakeholders.", "1: Unclear; 3: Clear and timely; 5: Influences and aligns others."),
                ("Teamwork", "Works well with others toward shared goals.", "1: Works alone; 3: Cooperates well; 5: Lifts the whole team."),
                ("Problem Solving", "Finds practical solutions to difficult problems.", "1: Needs guidance; 3: Solves independently; 5: Solves complex, unclear problems."),
                ("Initiative", "Takes action without being asked.", "1: Waits for direction; 3: Acts when needed; 5: Starts improvements on their own."),
                ("Time Management", "Plans and uses time well.", "1: Often late; 3: Plans and delivers on time; 5: Manages others' time too."),
                ("Adaptability", "Adjusts to change and new situations.", "1: Resists change; 3: Adjusts well; 5: Helps others through change."),
                ("Technical/Job Knowledge", "Knows the tools and skills the job needs.", "1: Learning; 3: Strong working knowledge; 5: Expert others rely on.")
            ];
            for (int index = 0; index < competencyItems.Length; index++)
            {
                (string? name, string? description, string? anchors) = competencyItems[index];
                framework.Items.Add(new CompetencyItem
                {
                    Id = Guid.NewGuid(),
                    Name = name,
                    Description = description,
                    BehavioralAnchors = anchors,
                    SortOrder = index
                });
            }
            db.CompetencyFrameworks.Add(framework);
            await db.SaveChangesAsync(ct);
        }

        if (await db.GoalPlans.AnyAsync(ct))
        {
            return;
        }

        // 1. Swopna Rani (Manager under Shrikanth) -> Approved (100% weightage, ready for Admin Unlock demo)
        GoalPlan kavitaPlan = CreatePlan(
            ActiveCycleId, MgrSwopnaId, GoalPlanStatus.Approved,
            submittedAt: DateTime.UtcNow.AddDays(-5),
            approvedAt: DateTime.UtcNow.AddDays(-3),
            approvedBy: MgrShrikanthId,
            kras:
            [
                ("Engineering Squad Delivery & Velocity", "Deliver Q1-Q2 roadmap commitments with predictable sprint throughput.", 50.00m,
                    [("Sprint Commitment Predictability", "90", "%", "Jira velocity report"), ("Production Incident MTTR", "30", "mins", "Incident log")]),
                ("Team Coaching & Performance Reviews", "Conduct regular 1:1s and timely goal reviews for direct reports.", 50.00m,
                    [("On-Time Goal Reviews", "100", "%", "PeoplePulse audit"), ("Engineer Retention", "95", "%", "People Ops report")])
            ]);
        kavitaPlan.Reviews.Add(new KraReview
        {
            Id = Guid.NewGuid(),
            GoalPlanId = kavitaPlan.Id,
            ReviewerId = MgrShrikanthId,
            ReviewerName = "Shrikanth Rao",
            ReviewerRole = "L1",
            Decision = "Approved",
            Comment = "Strong squad ownership and measurable delivery measures.",
            CreatedAtUtc = DateTime.UtcNow.AddDays(-3)
        });

        // 2. Reshma Shaikh (Employee under Karunesh) -> Submitted (100% weightage, ready for Karunesh review)
        GoalPlan priyaPlan = CreatePlan(
            ActiveCycleId, EmpReshmaId, GoalPlanStatus.Submitted,
            submittedAt: DateTime.UtcNow.AddDays(-2),
            kras:
            [
                ("E2E Automation & Release Quality", "Expand automated regression coverage across core appraisal workflows.", 60.00m,
                    [("Critical Flows Automated", "95", "%", "CI Vitest & Playwright suite"), ("Escaped P1 Defects", "0", "count", "Release tracker")]),
                ("Design System & Accessibility", "Verify responsive layouts and WCAG AA compliance across mobile/desktop.", 40.00m,
                    [("Lighthouse Accessibility Score", "95", "score", "Automated CI audit")])
            ]);

        // 3. Rakesh Mandal (Employee under Swopna / L2 Shrikanth) -> Draft (80% weightage -> demonstrates sticky 100% guard)
        GoalPlan aaravPlan = CreatePlan(
            ActiveCycleId, EmpRakeshId, GoalPlanStatus.Draft,
            kras:
            [
                ("API Platform Reliability & Latency", "Improve core API availability and p99 tail latency.", 50.00m,
                    [("API Availability SLA", "99.95", "%", "Uptime monitor")]),
                ("Event-Driven Architecture & Security", "Maintain clean audit trails and zero high-severity scan findings.", 30.00m,
                    [("Critical/High Scan Issues", "0", "count", "CI Trivy/Semgrep")])
            ]);

        await db.GoalPlans.AddRangeAsync([kavitaPlan, priyaPlan, aaravPlan], ct);
        await db.AuditLogs.AddRangeAsync([
            new AuditLog
            {
                Id = Guid.NewGuid(), ActorId = MgrShrikanthId, ActorRole = "L1",
                Action = "GoalsApproved", EntityType = nameof(GoalPlan), EntityId = kavitaPlan.Id,
                CycleId = ActiveCycleId, EmployeeId = MgrSwopnaId, Reason = "Strong squad ownership and measurable delivery measures.",
                CorrelationId = "seed-1", CreatedAtUtc = DateTime.UtcNow.AddDays(-3)
            },
            new AuditLog
            {
                Id = Guid.NewGuid(), ActorId = EmpReshmaId, ActorRole = "Employee",
                Action = "GoalsSubmitted", EntityType = nameof(GoalPlan), EntityId = priyaPlan.Id,
                CycleId = ActiveCycleId, EmployeeId = EmpReshmaId, CorrelationId = "seed-2",
                CreatedAtUtc = DateTime.UtcNow.AddDays(-2)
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

        int kraOrder = 1;
        foreach ((string? title, string? desc, decimal weight, (string metric, string target, string unit, string method)[]? kpiDefs) in kras)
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
            int kpiOrder = 1;
            foreach ((string? metric, string? target, string? unit, string? method) in kpiDefs)
            {
                kra.Kpis.Add(new Kpi
                {
                    Id = Guid.NewGuid(),
                    KraId = kra.Id,
                    MetricName = metric,
                    TargetValue = target,
                    Unit = unit,
                    Direction = metric!.Contains("MTTR", StringComparison.Ordinal) || metric.Contains("Issues", StringComparison.Ordinal) || metric.Contains("Defects", StringComparison.Ordinal) ? "Lower" : "Higher",
                    MeasurementMethod = method,
                    SortOrder = kpiOrder++
                });
            }
            plan.Kras.Add(kra);
        }

        return plan;
    }
}
