using System.Net;
using Contracts.Events;
using MassTransit;
using NotificationService.Services;

namespace NotificationService.Consumers;

public sealed class GoalSubmittedConsumer(IEmailSender emailSender, InAppNotificationStore store) : IConsumer<GoalSubmittedEvent>
{
    public async Task Consume(ConsumeContext<GoalSubmittedEvent> context)
    {
        var e = context.Message;
        var recipientEmail = !string.IsNullOrWhiteSpace(e.L1ManagerEmail) ? e.L1ManagerEmail : e.EmployeeEmail;
        var recipientName = !string.IsNullOrWhiteSpace(e.L1ManagerName) ? e.L1ManagerName : e.EmployeeName;
        var subject = $"[Appraisal] {e.EmployeeName} submitted goals ({e.CycleName})";
        var summary = $"{e.EmployeeName} submitted {e.KraCount} KRA(s) totaling {e.TotalWeightage:0.00}% for {e.CycleName}.";

        var html = $"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#0f172a;">Goals Submitted for Review</h2>
              <p style="color:#475569;line-height:1.5;">
                <strong>{WebUtility.HtmlEncode(e.EmployeeName)}</strong> has submitted their KRA/KPI goals for
                <strong>{WebUtility.HtmlEncode(e.CycleName)}</strong>.
              </p>
              <p style="color:#334155;">KRAs: <strong>{e.KraCount}</strong> &bull; Total Weightage: <strong>{e.TotalWeightage:0.00}%</strong></p>
              <p style="font-size:12px;color:#64748b;margin-top:20px;">Correlation ID: {e.CorrelationId}</p>
            </div>
            """;

        await store.PushAsync(recipientEmail, "GoalSubmitted", subject, "Goals Submitted for Review", summary, e.CorrelationId, context.CancellationToken);
        await emailSender.SendHtmlAsync(recipientEmail, recipientName ?? "Manager", subject, html, context.CancellationToken);
    }
}

public sealed class GoalReviewedConsumer(IEmailSender emailSender, InAppNotificationStore store) : IConsumer<GoalReviewedEvent>
{
    public async Task Consume(ConsumeContext<GoalReviewedEvent> context)
    {
        var e = context.Message;
        var statusLabel = e.Decision == "Approved" ? "Approved" : "Changes Requested";
        var subject = $"[Appraisal] Your goals were {statusLabel}";
        var summary = $"{e.ReviewerName} marked your goals for {e.CycleName} as {statusLabel}.{(string.IsNullOrWhiteSpace(e.Comment) ? "" : $" Note: {e.Comment}")}";
        var commentHtml = string.IsNullOrWhiteSpace(e.Comment)
            ? ""
            : $"<blockquote style=\"border-left:3px solid #2563eb;padding-left:12px;color:#334155;\">{WebUtility.HtmlEncode(e.Comment)}</blockquote>";

        var html = $"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#0f172a;">Goal Plan {statusLabel}</h2>
              <p style="color:#475569;line-height:1.5;">
                Hi {WebUtility.HtmlEncode(e.EmployeeName)}, <strong>{WebUtility.HtmlEncode(e.ReviewerName)}</strong>
                marked your goals for <strong>{WebUtility.HtmlEncode(e.CycleName)}</strong> as <strong>{statusLabel}</strong>.
              </p>
              {commentHtml}
            </div>
            """;

        await store.PushAsync(e.EmployeeEmail, $"Goal{e.Decision}", subject, $"Goal Plan {statusLabel}", summary, e.CorrelationId, context.CancellationToken);
        await emailSender.SendHtmlAsync(e.EmployeeEmail, e.EmployeeName, subject, html, context.CancellationToken);
    }
}

public sealed class GoalUnlockedConsumer(IEmailSender emailSender, InAppNotificationStore store) : IConsumer<GoalUnlockedEvent>
{
    public async Task Consume(ConsumeContext<GoalUnlockedEvent> context)
    {
        var e = context.Message;
        var subject = "[Appraisal] Your goals were unlocked for edits";
        var summary = $"HR ({e.UnlockedByHrName}) unlocked your {e.CycleName} goals. Reason: {e.Reason}";

        var html = $"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#0f172a;">Goal Plan Unlocked by HR</h2>
              <p style="color:#475569;line-height:1.5;">
                Hi {WebUtility.HtmlEncode(e.EmployeeName)}, HR ({WebUtility.HtmlEncode(e.UnlockedByHrName)}) unlocked your goals
                for <strong>{WebUtility.HtmlEncode(e.CycleName)}</strong> so you can revise and resubmit.
              </p>
              <p style="color:#334155;"><strong>Reason:</strong> {WebUtility.HtmlEncode(e.Reason)}</p>
            </div>
            """;

        await store.PushAsync(e.EmployeeEmail, "GoalUnlocked", subject, "Goal Plan Unlocked by HR", summary, e.CorrelationId, context.CancellationToken);
        await emailSender.SendHtmlAsync(e.EmployeeEmail, e.EmployeeName, subject, html, context.CancellationToken);
    }
}

public sealed class AppraisalNotificationConsumer(IEmailSender emailSender, InAppNotificationStore store) : IConsumer<AppraisalNotificationEvent>
{
    public async Task Consume(ConsumeContext<AppraisalNotificationEvent> context)
    {
        var e = context.Message;
        var html = $"""
            <div style="font-family:Inter,Arial,sans-serif;max-width:560px;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#0f172a;">{WebUtility.HtmlEncode(e.Headline)}</h2>
              <p style="color:#475569;line-height:1.5;">{WebUtility.HtmlEncode(e.Body)}</p>
              <p style="font-size:12px;color:#64748b;margin-top:20px;">Correlation ID: {e.CorrelationId}</p>
            </div>
            """;

        await store.PushAsync(e.RecipientEmail, e.EventType, e.Subject, e.Headline, e.Body, e.CorrelationId, context.CancellationToken);
        await emailSender.SendHtmlAsync(
            e.RecipientEmail,
            string.IsNullOrWhiteSpace(e.RecipientName) ? e.RecipientEmail : e.RecipientName,
            e.Subject,
            html,
            context.CancellationToken);
    }
}
