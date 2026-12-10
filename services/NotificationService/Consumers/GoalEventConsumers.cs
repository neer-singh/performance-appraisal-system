using System.Net;
using Contracts.Events;
using MassTransit;
using NotificationService.Services;

namespace NotificationService.Consumers;

public sealed class GoalSubmittedConsumer(IEmailSender emailSender) : IConsumer<GoalSubmittedEvent>
{
    public async Task Consume(ConsumeContext<GoalSubmittedEvent> context)
    {
        var e = context.Message;
        var recipientEmail = !string.IsNullOrWhiteSpace(e.L1ManagerEmail) ? e.L1ManagerEmail : e.EmployeeEmail;
        var recipientName = !string.IsNullOrWhiteSpace(e.L1ManagerName) ? e.L1ManagerName : e.EmployeeName;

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

        await emailSender.SendHtmlAsync(
            recipientEmail,
            recipientName ?? "Manager",
            $"[Appraisal] {e.EmployeeName} submitted goals ({e.CycleName})",
            html,
            context.CancellationToken);
    }
}

public sealed class GoalReviewedConsumer(IEmailSender emailSender) : IConsumer<GoalReviewedEvent>
{
    public async Task Consume(ConsumeContext<GoalReviewedEvent> context)
    {
        var e = context.Message;
        var statusLabel = e.Decision == "Approved" ? "Approved" : "Changes Requested";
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

        await emailSender.SendHtmlAsync(
            e.EmployeeEmail,
            e.EmployeeName,
            $"[Appraisal] Your goals were {statusLabel}",
            html,
            context.CancellationToken);
    }
}

public sealed class GoalUnlockedConsumer(IEmailSender emailSender) : IConsumer<GoalUnlockedEvent>
{
    public async Task Consume(ConsumeContext<GoalUnlockedEvent> context)
    {
        var e = context.Message;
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

        await emailSender.SendHtmlAsync(
            e.EmployeeEmail,
            e.EmployeeName,
            $"[Appraisal] Your goals were unlocked for edits",
            html,
            context.CancellationToken);
    }
}
