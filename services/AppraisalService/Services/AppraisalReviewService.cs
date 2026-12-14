using System.Text.Json;

using AppraisalService.Contracts;
using AppraisalService.Data;
using AppraisalService.Domain;

using Contracts.Security;

using MassTransit;

using Microsoft.EntityFrameworkCore;

namespace AppraisalService.Services;

public sealed class AppraisalReviewService(
    AppraisalDbContext db,
    IOrgClient orgClient,
    IConfiguration configuration,
    IPublishEndpoint? publishEndpoint = null)
{
    private readonly decimal _kraWeight = ReadWeights(configuration).Kra;
    private readonly decimal _competencyWeight = ReadWeights(configuration).Competency;

    public async Task<ServiceResult<List<CompetencyFrameworkDto>>> GetFrameworksAsync(
        Guid? departmentId, string? role, CancellationToken ct)
    {
        string? normalizedRole = string.IsNullOrWhiteSpace(role) ? null : role.Trim();
        if (role is { Length: > 64 } ||
            (normalizedRole is not null &&
             !new[] { AppRoles.Employee, AppRoles.Manager, AppRoles.Admin }
                 .Contains(normalizedRole, StringComparer.OrdinalIgnoreCase)))
        {
            return Bad<List<CompetencyFrameworkDto>>("Role must be Employee, Manager, Admin, or empty.");
        }

        List<CompetencyFramework> frameworks = await db.CompetencyFrameworks.Include(x => x.Items)
            .Where(x => x.IsActive &&
                        (x.DepartmentId == null || x.DepartmentId == departmentId) &&
                        (x.Role == null || x.Role == normalizedRole))
            .OrderBy(x => x.Name).ToListAsync(ct);
        return Ok(frameworks.Select(ToDto).ToList());
    }

    public async Task<ServiceResult<CompetencyFrameworkDto>> SaveFrameworkAsync(
        Guid actorId, IReadOnlyCollection<string> roles, SaveCompetencyFrameworkRequest request, CancellationToken ct)
    {
        if (!IsAdmin(roles))
        {
            return Forbidden<CompetencyFrameworkDto>("Only HR/Admin can manage competency frameworks.");
        }

        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 160 ||
            request.Items is null || request.Items.Count is < 4 or > 6)
        {
            return Bad<CompetencyFrameworkDto>("A framework needs a name of at most 160 characters and 4 to 6 competency items.");
        }

        if (request.Role is { Length: > 64 } ||
            (!string.IsNullOrWhiteSpace(request.Role) &&
             !new[] { AppRoles.Employee, AppRoles.Manager, AppRoles.Admin }
                 .Contains(request.Role.Trim(), StringComparer.OrdinalIgnoreCase)))
        {
            return Bad<CompetencyFrameworkDto>("Role must be Employee, Manager, Admin, or empty.");
        }

        if (request.Items.Any(x => x is null ||
                                   string.IsNullOrWhiteSpace(x.Name) || x.Name.Length > 160 ||
                                   (x.Description?.Length ?? 0) > 2000 ||
                                   string.IsNullOrWhiteSpace(x.BehavioralAnchors) || x.BehavioralAnchors.Length > 4000))
        {
            return Bad<CompetencyFrameworkDto>(
                "Each competency needs a name of at most 160 characters and behavioral anchors of at most 4000 characters; descriptions cannot exceed 2000 characters.");
        }

        if (request.DepartmentId.HasValue &&
            await orgClient.GetDepartmentAsync(request.DepartmentId.Value, ct) is null)
        {
            return Bad<CompetencyFrameworkDto>("Department does not exist.");
        }

        var framework = new CompetencyFramework
        {
            Id = Guid.NewGuid(),
            Name = request.Name.Trim(),
            Role = string.IsNullOrWhiteSpace(request.Role) ? null : request.Role.Trim(),
            DepartmentId = request.DepartmentId,
            IsActive = request.IsActive
        };
        int order = 0;
        foreach (CompetencyItemInput? item in request.Items.OrderBy(x => x.SortOrder))
        {
            framework.Items.Add(new CompetencyItem
            {
                Id = Guid.NewGuid(),
                Name = item.Name.Trim(),
                Description = item.Description?.Trim() ?? "",
                BehavioralAnchors = item.BehavioralAnchors.Trim(),
                SortOrder = order++
            });
        }

        db.CompetencyFrameworks.Add(framework);
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = AppRoles.Admin,
            Action = "CompetencyFrameworkCreated",
            EntityType = nameof(CompetencyFramework),
            EntityId = framework.Id,
            CycleId = Guid.Empty,
            EmployeeId = Guid.Empty,
            AfterJson = JsonSerializer.Serialize(new { framework.Name, ItemCount = framework.Items.Count })
        });
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(framework));
    }

    /// <summary>Replaces (request given) or retires a framework that no review has used yet.</summary>
    public async Task<ServiceResult<CompetencyFrameworkDto>> ChangeFrameworkAsync(
        Guid frameworkId, Guid actorId, IReadOnlyCollection<string> roles,
        SaveCompetencyFrameworkRequest? replacement, string? reason, CancellationToken ct)
    {
        if (!IsAdmin(roles))
        {
            return Forbidden<CompetencyFrameworkDto>("Only HR/Admin can manage competency frameworks.");
        }

        string why = reason?.Trim() ?? string.Empty;
        if (replacement is null && why.Length is < 5 or > 500)
        {
            return Bad<CompetencyFrameworkDto>("Give a reason of 5 to 500 characters.");
        }

        CompetencyFramework? current = await db.CompetencyFrameworks.Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == frameworkId && x.IsActive, ct);
        if (current is null)
        {
            return NotFound<CompetencyFrameworkDto>("Framework not found.");
        }

        List<Guid> itemIds = current.Items.Select(x => x.Id).ToList();
        if (await db.CompetencyRatings.AnyAsync(x => itemIds.Contains(x.CompetencyItemId), ct))
        {
            return new ServiceResult<CompetencyFrameworkDto>(false, StatusCodes.Status409Conflict,
                Error: "Reviews already use this framework, so it cannot be changed or deleted.");
        }

        CompetencyFrameworkDto result = ToDto(current);
        if (replacement is not null)
        {
            ServiceResult<CompetencyFrameworkDto> saved = await SaveFrameworkAsync(actorId, roles, replacement, ct);
            if (!saved.Success)
            {
                return saved;
            }

            result = saved.Data!;
        }

        current.IsActive = false;
        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = AppRoles.Admin,
            Action = replacement is null ? "CompetencyFrameworkDeleted" : "CompetencyFrameworkReplaced",
            EntityType = nameof(CompetencyFramework),
            EntityId = current.Id,
            CycleId = Guid.Empty,
            EmployeeId = Guid.Empty,
            Reason = why.Length > 0 ? why : null,
            BeforeJson = JsonSerializer.Serialize(new { current.Name, ItemCount = current.Items.Count })
        });
        await db.SaveChangesAsync(ct);
        return Ok(result);
    }

    public async Task<ServiceResult<AppraisalReviewDto>> GetReviewAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        ServiceResult<AppraisalReviewDto>? access = await CheckReviewAccessAsync(employeeId, actorId, roles, cycleId, ct);
        if (access is not null)
        {
            return access;
        }

        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            return new ServiceResult<AppraisalReviewDto>(true, StatusCodes.Status200OK,
                new AppraisalReviewDto(Guid.Empty, cycleId, employeeId, Guid.Empty, AppraisalReviewStatus.NotStarted.ToString(),
                    null, null, null, null, null, null, null, null, null, null, null, _kraWeight, _competencyWeight, [], [], []));
        }

        // Redact uncalibrated manager scores & narrative feedback from the employee until HR finalizes Calibration
        bool redactForEmployee = employeeId == actorId && !IsAdmin(roles) && review.Status != AppraisalReviewStatus.Calibrated;
        return Ok(ToDto(review, redactForEmployee));
    }

    public async Task<ServiceResult<AppraisalReviewDto>> SaveSelfDraftAsync(
        Guid cycleId, Guid employeeId, Guid actorId, string actorRole, string correlationId,
        SaveSelfAppraisalRequest request, CancellationToken ct)
    {
        if (employeeId != actorId)
        {
            return Forbidden<AppraisalReviewDto>("Only the employee can edit their self-appraisal.");
        }

        if (request.Ratings is null || request.Ratings.Any(x =>
                x is null || string.IsNullOrWhiteSpace(x.AchievementSummary) ||
                x.AchievementSummary.Length > 4000 || (x.EvidenceLinks?.Length ?? 0) > 4000))
        {
            return Bad<AppraisalReviewDto>(
                "Each KRA needs an achievement summary of at most 4000 characters; evidence links cannot exceed 4000 characters.");
        }

        if (request.CompetencyRatings?.Any(x => x is null || (x.Comment?.Length ?? 0) > 2000) == true)
        {
            return Bad<AppraisalReviewDto>("Competency comments cannot exceed 2000 characters.");
        }

        GoalPlan? plan = await db.GoalPlans.Include(x => x.Kras)
            .FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);
        if (plan is null || plan.Status is not (GoalPlanStatus.Approved or GoalPlanStatus.Locked))
        {
            return Conflict<AppraisalReviewDto>("Self-appraisal requires approved goals.");
        }

        OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
        if (employee is null)
        {
            return NotFound<AppraisalReviewDto>("Employee not found.");
        }

        List<Guid> competencyIds = await db.CompetencyItems
            .Where(i => i.CompetencyFramework!.IsActive &&
                (i.CompetencyFramework.DepartmentId == null || i.CompetencyFramework.DepartmentId == employee.DepartmentId) &&
                (i.CompetencyFramework.Role == null || i.CompetencyFramework.Role == employee.Role))
            .Select(i => i.Id).ToListAsync(ct);
        List<CompetencyRatingInput> competencyRatings = request.CompetencyRatings ?? [];
        if (competencyRatings.Count != competencyIds.Count ||
            competencyRatings.Any(x => x is null) ||
            competencyRatings.Select(x => x.CompetencyItemId).Distinct().Count() != competencyRatings.Count ||
            competencyRatings.Any(x => !competencyIds.Contains(x.CompetencyItemId) || !ValidScore(x.Score)))
        {
            return Bad<AppraisalReviewDto>("Provide a 1-5 self-rating for every applicable competency.");
        }

        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            if (plan.Status == GoalPlanStatus.Approved)
            {
                plan.Status = GoalPlanStatus.Locked;
                plan.LockedAtUtc = DateTime.UtcNow;
                plan.UpdatedAtUtc = DateTime.UtcNow;
                AddAudit(actorId, actorRole, "GoalsAutoLockedForAppraisal", plan.Id, cycleId, employeeId,
                    nameof(GoalPlanStatus.Approved), nameof(GoalPlanStatus.Locked), correlationId);
            }
            review = new AppraisalReview
            {
                Id = Guid.NewGuid(),
                CycleId = cycleId,
                EmployeeId = employeeId,
                GoalPlanId = plan.Id,
                Status = AppraisalReviewStatus.SelfDraft
            };
            db.AppraisalReviews.Add(review);
            AddAudit(actorId, actorRole, "AppraisalStarted", review.Id, cycleId, employeeId, null,
                review.Status.ToString(), correlationId);
        }
        if (review.Status != AppraisalReviewStatus.SelfDraft)
        {
            return Conflict<AppraisalReviewDto>("Self-appraisal is locked after submission.");
        }

        if (request.Ratings.Count != plan.Kras.Count ||
            request.Ratings.Any(x => x is null) ||
            request.Ratings.Select(x => x.KraId).Distinct().Count() != request.Ratings.Count ||
            request.Ratings.Any(x => plan.Kras.All(k => k.Id != x.KraId) || !ValidScore(x.Score) ||
                                     string.IsNullOrWhiteSpace(x.AchievementSummary)))
        {
            return Bad<AppraisalReviewDto>("Provide exactly one 1-5 self-rating for each approved KRA.");
        }

        foreach (GoalSelfRatingInput input in request.Ratings)
        {
            GoalSelfRating? rating = review.GoalSelfRatings.FirstOrDefault(x => x.KraId == input.KraId);
            if (rating is null)
            {
                rating = new GoalSelfRating { Id = Guid.NewGuid(), AppraisalReviewId = review.Id, KraId = input.KraId };
                review.GoalSelfRatings.Add(rating);
            }
            rating.AchievementSummary = input.AchievementSummary.Trim();
            rating.EvidenceLinks = input.EvidenceLinks?.Trim();
            rating.Score = input.Score;
            rating.UpdatedAtUtc = DateTime.UtcNow;
        }
        foreach (CompetencyRatingInput input in competencyRatings)
        {
            CompetencyRating? rating = review.CompetencyRatings.FirstOrDefault(x =>
                x.CompetencyItemId == input.CompetencyItemId && x.Level == ReviewLevel.Self);
            if (rating is null)
            {
                rating = new CompetencyRating
                {
                    Id = Guid.NewGuid(),
                    AppraisalReviewId = review.Id,
                    CompetencyItemId = input.CompetencyItemId,
                    Level = ReviewLevel.Self
                };
                review.CompetencyRatings.Add(rating);
            }
            rating.ReviewerId = actorId;
            rating.Score = input.Score;
            rating.Comment = input.Comment?.Trim();
            rating.UpdatedAtUtc = DateTime.UtcNow;
        }
        review.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, actorRole, "SelfAppraisalDraftSaved", review.Id, cycleId, employeeId, null,
            JsonSerializer.Serialize(new { RatingCount = request.Ratings.Count }), correlationId);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto((await LoadReviewAsync(cycleId, employeeId, ct))!));
    }

    public async Task<ServiceResult<AppraisalReviewDto>> SubmitSelfAsync(
        Guid cycleId, Guid employeeId, Guid actorId, string actorRole, string correlationId, CancellationToken ct)
    {
        if (employeeId != actorId)
        {
            return Forbidden<AppraisalReviewDto>("Only the employee can submit their self-appraisal.");
        }

        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            return NotFound<AppraisalReviewDto>("Start and save the self-appraisal before submitting.");
        }

        if (review.Status != AppraisalReviewStatus.SelfDraft)
        {
            return Conflict<AppraisalReviewDto>("Self-appraisal is not in draft.");
        }

        int kraCount = await db.Kras.CountAsync(x => x.GoalPlanId == review.GoalPlanId, ct);
        if (review.GoalSelfRatings.Count != kraCount || review.GoalSelfRatings.Any(x => string.IsNullOrWhiteSpace(x.AchievementSummary)))
        {
            return Bad<AppraisalReviewDto>("Every KRA needs an achievement summary and self-rating.");
        }

        OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
        if (employee is null)
        {
            return NotFound<AppraisalReviewDto>("Employee not found.");
        }

        List<Guid> competencyIds = await db.CompetencyItems
            .Where(i => i.CompetencyFramework!.IsActive &&
                (i.CompetencyFramework.DepartmentId == null || i.CompetencyFramework.DepartmentId == employee.DepartmentId) &&
                (i.CompetencyFramework.Role == null || i.CompetencyFramework.Role == employee.Role))
            .Select(i => i.Id).ToListAsync(ct);
        var selfCompetencies = review.CompetencyRatings.Where(x => x.Level == ReviewLevel.Self).ToList();
        if (selfCompetencies.Count != competencyIds.Count || selfCompetencies.Any(x => !competencyIds.Contains(x.CompetencyItemId)))
        {
            return Bad<AppraisalReviewDto>("Every applicable competency needs a self-rating.");
        }

        review.Status = AppraisalReviewStatus.SelfSubmitted;
        review.SelfSubmittedAtUtc = review.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, actorRole, "SelfAppraisalSubmitted", review.Id, cycleId, employeeId,
            AppraisalReviewStatus.SelfDraft.ToString(), review.Status.ToString(), correlationId);
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        Guid corr = Guid.TryParse(correlationId, out Guid cid) ? cid : Guid.NewGuid();
        await NotificationHelper.SendAsync(
            publishEndpoint,
            employee.L1ManagerEmail,
            employee.L1ManagerName,
            "SelfReviewSubmitted",
            $"[Appraisal] Self-review submitted by {employee.FullName}",
            "Self-Appraisal Submitted for L1 Review",
            $"{employee.FullName} has submitted their self-appraisal and is ready for your L1 evaluation.",
            corr,
            ct);

        await db.SaveChangesAsync(ct);

        return Ok(ToDto(review, redactManagerFeedback: true));
    }

    public async Task<ServiceResult<AppraisalReviewDto>> SubmitManagerReviewAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, string correlationId,
        ReviewLevel level, SubmitManagerReviewRequest request, CancellationToken ct)
    {
        bool isAdmin = roles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
        if (!isAdmin && !roles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase))
        {
            return Forbidden<AppraisalReviewDto>("Manager role required.");
        }

        if (actorId == employeeId)
        {
            return Forbidden<AppraisalReviewDto>("Self-review is not permitted.");
        }

        if (request.KraRatings is null || request.CompetencyRatings is null ||
            request.KraRatings.Any(x => x is null || (x.Comment?.Length ?? 0) > 2000) ||
            request.CompetencyRatings.Any(x => x is null || (x.Comment?.Length ?? 0) > 2000) ||
            (request.Strengths?.Length ?? 0) > 4000 ||
            (request.GrowthAreas?.Length ?? 0) > 4000 ||
            (request.PrivateNote?.Length ?? 0) > 4000)
        {
            return Bad<AppraisalReviewDto>(
                "Review comments cannot exceed 2000 characters; strengths, growth areas, and private notes cannot exceed 4000 characters.");
        }

        OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
        if (employee is null)
        {
            return NotFound<AppraisalReviewDto>("Employee not found.");
        }

        // Admin may review at L1 or L2 for anyone; the review records the Admin as reviewer.
        if (!isAdmin)
        {
            CanManageDto relationship = await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct);
            if (!relationship.CanManage ||
                !string.Equals(relationship.Relationship, level.ToString(), StringComparison.OrdinalIgnoreCase))
            {
                return Forbidden<AppraisalReviewDto>($"Only the assigned {level} manager may review this employee.");
            }
        }

        List<OrgUserDto> reportingTree = await orgClient.GetReportingTreeAsync(actorId, cycleId, includeAllForAdmin: isAdmin, ct);
        OrgUserDto? cycleEmployee = reportingTree.FirstOrDefault(x => x.Id == employeeId);
        if (cycleEmployee is null)
        {
            return Forbidden<AppraisalReviewDto>("Employee is not in this cycle's reporting snapshot.");
        }

        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            return NotFound<AppraisalReviewDto>("Self-appraisal not found.");
        }

        AppraisalReviewStatus requiredStatus = level == ReviewLevel.L1 ? AppraisalReviewStatus.SelfSubmitted : AppraisalReviewStatus.L1Submitted;
        if (review.Status != requiredStatus)
        {
            return Conflict<AppraisalReviewDto>($"Review must be in '{requiredStatus}' state before {level} review.");
        }

        List<Guid> kras = await db.Kras.Where(x => x.GoalPlanId == review.GoalPlanId).Select(x => x.Id).ToListAsync(ct);
        if (request.KraRatings is null || request.CompetencyRatings is null ||
            request.KraRatings.Count != kras.Count ||
            request.KraRatings.Any(x => x is null) ||
            request.KraRatings.Select(x => x.KraId).Distinct().Count() != request.KraRatings.Count ||
            request.KraRatings.Any(x => !kras.Contains(x.KraId) || !ValidScore(x.Score)))
        {
            return Bad<AppraisalReviewDto>("Provide exactly one 1-5 rating for every KRA.");
        }

        if (request.CompetencyRatings.Any(x => x is null || !ValidScore(x.Score)))
        {
            return Bad<AppraisalReviewDto>("Competency scores must be between 1 and 5.");
        }

        List<Guid> frameworkItemIds = await db.CompetencyItems
            .Where(i => i.CompetencyFramework!.IsActive &&
                (i.CompetencyFramework.DepartmentId == null || i.CompetencyFramework.DepartmentId == employee!.DepartmentId) &&
                (i.CompetencyFramework.Role == null || i.CompetencyFramework.Role == employee!.Role))
            .Select(i => i.Id).ToListAsync(ct);
        if (request.CompetencyRatings.Any(x => !frameworkItemIds.Contains(x.CompetencyItemId)) ||
            request.CompetencyRatings.Select(x => x.CompetencyItemId).Distinct().Count() != request.CompetencyRatings.Count)
        {
            return Bad<AppraisalReviewDto>("Ratings must reference unique items in the employee's competency framework.");
        }

        int expectedCompetencyCount = frameworkItemIds.Count;
        if (expectedCompetencyCount > 0 && request.CompetencyRatings.Count != expectedCompetencyCount)
        {
            return Bad<AppraisalReviewDto>("Provide a rating for every applicable competency.");
        }

        if (level == ReviewLevel.L2 && string.IsNullOrWhiteSpace(request.PrivateNote))
        {
            return Bad<AppraisalReviewDto>("An L2 private note is required.");
        }

        foreach (ManagerKraRatingInput input in request.KraRatings)
        {
            ManagerKraRating? existing = review.ManagerKraRatings.FirstOrDefault(x => x.KraId == input.KraId && x.Level == level);
            if (existing is null)
            {
                existing = new ManagerKraRating
                {
                    Id = Guid.NewGuid(),
                    AppraisalReviewId = review.Id,
                    KraId = input.KraId,
                    Level = level
                };
                review.ManagerKraRatings.Add(existing);
            }
            existing.ReviewerId = actorId;
            existing.Score = input.Score;
            existing.Comment = input.Comment?.Trim();
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }
        foreach (CompetencyRatingInput input in request.CompetencyRatings)
        {
            CompetencyRating? existing = review.CompetencyRatings.FirstOrDefault(x => x.CompetencyItemId == input.CompetencyItemId && x.Level == level);
            if (existing is null)
            {
                existing = new CompetencyRating
                {
                    Id = Guid.NewGuid(),
                    AppraisalReviewId = review.Id,
                    CompetencyItemId = input.CompetencyItemId,
                    Level = level
                };
                review.CompetencyRatings.Add(existing);
            }
            existing.ReviewerId = actorId;
            existing.Score = input.Score;
            existing.Comment = input.Comment?.Trim();
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }

        AppraisalReviewStatus previousStatus = review.Status;
        if (level == ReviewLevel.L1)
        {
            review.Status = cycleEmployee.L2ManagerId is null ? AppraisalReviewStatus.L2Submitted : AppraisalReviewStatus.L1Submitted;
            review.L1SubmittedAtUtc = DateTime.UtcNow;
            review.L1Strengths = request.Strengths?.Trim();
            review.L1GrowthAreas = request.GrowthAreas?.Trim();
        }
        else
        {
            review.Status = AppraisalReviewStatus.L2Submitted;
            review.L2SubmittedAtUtc = DateTime.UtcNow;
            review.L2Strengths = request.Strengths?.Trim();
            review.L2GrowthAreas = request.GrowthAreas?.Trim();
            db.L2PrivateNotes.Add(new L2PrivateNote
            {
                Id = Guid.NewGuid(),
                AppraisalReviewId = review.Id,
                AuthorId = actorId,
                Note = request.PrivateNote!.Trim()
            });
        }
        await UpdateCompositeAsync(review, ct);
        review.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, level.ToString(), $"{level}ReviewSubmitted", review.Id, cycleId, employeeId,
            previousStatus.ToString(), JsonSerializer.Serialize(new { Status = review.Status.ToString(), request.KraRatings, request.CompetencyRatings }), correlationId);
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        Guid mgrCorr = Guid.TryParse(correlationId, out Guid mgrCid) ? mgrCid : Guid.NewGuid();
        if (review.Status == AppraisalReviewStatus.L1Submitted && employee!.L2ManagerId.HasValue)
        {
            OrgUserDto? l2 = await orgClient.GetUserAsync(employee.L2ManagerId.Value, ct);
            await NotificationHelper.SendAsync(
                publishEndpoint,
                l2?.Email,
                l2?.FullName,
                "L1ReviewSubmitted",
                $"[Appraisal] L2 skip-level review ready for {employee.FullName}",
                "L1 Review Completed — Skip-Level Action Required",
                $"L1 Manager completed the evaluation for {employee.FullName}. Please log in to complete your L2 review.",
                mgrCorr,
                ct);
        }
        else if (review.Status == AppraisalReviewStatus.L2Submitted)
        {
            await NotificationHelper.NotifyAdminsAsync(
                publishEndpoint,
                orgClient,
                actorId,
                cycleId,
                "L2ReviewSubmitted",
                $"[Appraisal] {employee!.FullName} is ready for HR calibration",
                "L2 Skip-Level Review Completed",
                $"Sequential L1/L2 evaluations for {employee.FullName} are complete and ready for Calibration & 9-Box finalization.",
                mgrCorr,
                ct);
        }

        await db.SaveChangesAsync(ct);

        return Ok(ToDto((await LoadReviewAsync(cycleId, employeeId, ct))!));
    }

    public async Task<ServiceResult<List<L2PrivateNoteDto>>> GetPrivateNotesAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, CancellationToken ct)
    {
        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            return NotFound<List<L2PrivateNoteDto>>("Appraisal review not found.");
        }

        if (!IsAdmin(roles))
        {
            if (!roles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase) || actorId == employeeId)
            {
                return Forbidden<List<L2PrivateNoteDto>>("L2/HR access required.");
            }

            OrgUserDto? employee = await orgClient.GetUserAsync(employeeId, ct);
            CanManageDto relationship = await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct);
            if (!relationship.CanManage ||
                !string.Equals(relationship.Relationship, "L2", StringComparison.OrdinalIgnoreCase))
            {
                return Forbidden<List<L2PrivateNoteDto>>("Only the assigned L2 manager or HR/Admin may view private notes.");
            }
        }
        List<L2PrivateNoteDto> notes = await db.L2PrivateNotes.Where(x => x.AppraisalReviewId == review.Id)
            .OrderBy(x => x.CreatedAtUtc)
            .Select(x => new L2PrivateNoteDto(x.Id, x.AuthorId, x.Note, x.CreatedAtUtc)).ToListAsync(ct);
        return Ok(notes);
    }

    public async Task<ServiceResult<AppraisalReviewDto>> CalibrateAsync(
        Guid cycleId, Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, string correlationId, CancellationToken ct)
    {
        if (!IsAdmin(roles))
        {
            return Forbidden<AppraisalReviewDto>("Only HR/Admin can calibrate reviews.");
        }

        AppraisalReview? review = await LoadReviewAsync(cycleId, employeeId, ct);
        if (review is null)
        {
            return NotFound<AppraisalReviewDto>("Appraisal review not found.");
        }

        if (review.Status != AppraisalReviewStatus.L2Submitted)
        {
            return Conflict<AppraisalReviewDto>("Only completed L2 reviews can be calibrated.");
        }

        AppraisalReviewStatus before = review.Status;
        review.Status = AppraisalReviewStatus.Calibrated;
        review.CalibratedAtUtc = review.UpdatedAtUtc = DateTime.UtcNow;
        AddAudit(actorId, AppRoles.Admin, "AppraisalCalibrated", review.Id, cycleId, employeeId,
            before.ToString(), review.Status.ToString(), correlationId);
        // Publish before saving: with the bus outbox the event commits atomically with this change.
        OrgUserDto? emp = await orgClient.GetUserAsync(employeeId, ct);
        Guid calCorr = Guid.TryParse(correlationId, out Guid calCid) ? calCid : Guid.NewGuid();
        await NotificationHelper.SendAsync(
            publishEndpoint,
            emp?.Email,
            emp?.FullName,
            "AppraisalCalibrated",
            "[Appraisal] Your calibrated appraisal summary is now available",
            "Appraisal Calibration Finalized",
            "HR has finalized cycle calibration. You can now view your calibrated summary and manager feedback inside Self-Review.",
            calCorr,
            ct);

        await db.SaveChangesAsync(ct);

        return Ok(ToDto(review));
    }

    private async Task<ServiceResult<AppraisalReviewDto>?> CheckReviewAccessAsync(
        Guid employeeId, Guid actorId, IReadOnlyCollection<string> roles, Guid cycleId, CancellationToken ct)
    {
        if (employeeId == actorId || IsAdmin(roles))
        {
            return null;
        }

        if (!roles.Contains(AppRoles.Manager, StringComparer.OrdinalIgnoreCase))
        {
            return Forbidden<AppraisalReviewDto>("Access denied.");
        }

        CanManageDto access = await orgClient.CanManageAsync(actorId, employeeId, cycleId, ct);
        return access.CanManage ? null : Forbidden<AppraisalReviewDto>("Access denied.");
    }

    private async Task<AppraisalReview?> LoadReviewAsync(Guid cycleId, Guid employeeId, CancellationToken ct) =>
        await db.AppraisalReviews
            .Include(x => x.GoalSelfRatings)
            .Include(x => x.ManagerKraRatings)
            .Include(x => x.CompetencyRatings)
            .FirstOrDefaultAsync(x => x.CycleId == cycleId && x.EmployeeId == employeeId, ct);

    private async Task UpdateCompositeAsync(AppraisalReview review, CancellationToken ct)
    {
        ReviewLevel latestLevel = review.ManagerKraRatings.Any(x => x.Level == ReviewLevel.L2)
            ? ReviewLevel.L2 : ReviewLevel.L1;
        var ratings = review.ManagerKraRatings.Where(x => x.Level == latestLevel).ToList();
        Dictionary<Guid, decimal> kraWeights = await db.Kras.Where(k => k.GoalPlanId == review.GoalPlanId)
            .ToDictionaryAsync(k => k.Id, k => k.Weightage, ct);
        decimal totalWeight = ratings.Sum(x => kraWeights.GetValueOrDefault(x.KraId));
        review.KraCompositeScore = totalWeight == 0 ? null :
            Math.Round(ratings.Sum(x => x.Score * kraWeights.GetValueOrDefault(x.KraId)) / totalWeight, 2, MidpointRounding.AwayFromZero);
        var compRatings = review.CompetencyRatings.Where(x => x.Level == latestLevel).ToList();
        review.CompetencyCompositeScore = compRatings.Count == 0 ? null :
            Math.Round((decimal)compRatings.Sum(x => x.Score) / compRatings.Count, 2, MidpointRounding.AwayFromZero);
        if (review.KraCompositeScore is not null && review.CompetencyCompositeScore is not null)
        {
            review.CompositeScore = Math.Round(
                review.KraCompositeScore.Value * _kraWeight / 100m +
                review.CompetencyCompositeScore.Value * _competencyWeight / 100m, 2, MidpointRounding.AwayFromZero);
        }
        else
        {
            review.CompositeScore = review.KraCompositeScore;
        }
    }

    private void AddAudit(Guid actorId, string role, string action, Guid entityId, Guid cycleId, Guid employeeId,
        string? before, string? after, string correlationId) => db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorId,
            ActorRole = role,
            Action = action,
            EntityType = nameof(AppraisalReview),
            EntityId = entityId,
            CycleId = cycleId,
            EmployeeId = employeeId,
            BeforeJson = before is null ? null : JsonSerializer.Serialize(new { Status = before }),
            AfterJson = after,
            CorrelationId = correlationId
        });

    private AppraisalReviewDto ToDto(AppraisalReview x, bool redactManagerFeedback = false) => new(
        x.Id, x.CycleId, x.EmployeeId, x.GoalPlanId, x.Status.ToString(), x.SelfSubmittedAtUtc,
        x.L1SubmittedAtUtc, x.L2SubmittedAtUtc, x.CalibratedAtUtc,
        redactManagerFeedback ? null : x.KraCompositeScore,
        redactManagerFeedback ? null : x.CompetencyCompositeScore,
        redactManagerFeedback ? null : x.CompositeScore,
        redactManagerFeedback ? null : x.L1Strengths,
        redactManagerFeedback ? null : x.L1GrowthAreas,
        redactManagerFeedback ? null : x.L2Strengths,
        redactManagerFeedback ? null : x.L2GrowthAreas,
        _kraWeight, _competencyWeight,
        [.. x.GoalSelfRatings.Select(r => new GoalSelfRatingDto(r.KraId, r.AchievementSummary, r.EvidenceLinks, r.Score))],
        redactManagerFeedback
            ? []
            : [.. x.ManagerKraRatings.Select(r => new ManagerKraRatingDto(r.KraId, r.ReviewerId, r.Level.ToString(), r.Score, r.Comment))],
        [.. x.CompetencyRatings
            .Where(r => !redactManagerFeedback || r.Level == ReviewLevel.Self)
            .Select(r => new CompetencyRatingDto(r.CompetencyItemId, r.ReviewerId, r.Level.ToString(), r.Score, r.Comment))]);

    private static CompetencyFrameworkDto ToDto(CompetencyFramework x) =>
        new(x.Id, x.Name, x.Role, x.DepartmentId, x.IsActive, [.. x.Items.OrderBy(i => i.SortOrder).Select(i => new CompetencyItemDto(i.Id, i.Name, i.Description, i.BehavioralAnchors, i.SortOrder))]);
    private static bool ValidScore(int score) => score is >= 1 and <= 5;
    private static (decimal Kra, decimal Competency) ReadWeights(IConfiguration configuration)
    {
        decimal kra = configuration.GetValue("AppraisalScoring:KraWeightPercent", 70m);
        decimal competency = configuration.GetValue("AppraisalScoring:CompetencyWeightPercent", 30m);
        if (kra < 0 || competency < 0 || kra + competency != 100m)
        {
            throw new InvalidOperationException("Appraisal scoring weights must be non-negative and sum to 100.");
        }

        return (kra, competency);
    }
    private static bool IsAdmin(IReadOnlyCollection<string> roles) => roles.Contains(AppRoles.Admin, StringComparer.OrdinalIgnoreCase);
    private static ServiceResult<T> Ok<T>(T data) => new(true, StatusCodes.Status200OK, data);
    private static ServiceResult<T> Bad<T>(string message) => new(false, StatusCodes.Status400BadRequest, Error: message);
    private static ServiceResult<T> Forbidden<T>(string message) => new(false, StatusCodes.Status403Forbidden, Error: message);
    private static ServiceResult<T> Conflict<T>(string message) => new(false, StatusCodes.Status409Conflict, Error: message);
    private static ServiceResult<T> NotFound<T>(string message) => new(false, StatusCodes.Status404NotFound, Error: message);
}
