using Contracts.Events;
using Contracts.Security;

using MassTransit;

namespace AppraisalService.Services;

internal static class NotificationHelper
{
    public static async Task SendAsync(
        IPublishEndpoint? bus,
        string? email,
        string? name,
        string eventType,
        string subject,
        string headline,
        string body,
        Guid correlationId,
        CancellationToken ct)
    {
        if (bus is null || string.IsNullOrWhiteSpace(email))
        {
            return;
        }

        await bus.Publish(new AppraisalNotificationEvent
        {
            CorrelationId = correlationId,
            EventType = eventType,
            RecipientEmail = email.Trim(),
            RecipientName = string.IsNullOrWhiteSpace(name) ? email.Trim() : name.Trim(),
            Subject = subject,
            Headline = headline,
            Body = body,
            OccurredAtUtc = DateTime.UtcNow
        }, ct);
    }

    public static async Task NotifyAdminsAsync(
        IPublishEndpoint? bus,
        IOrgClient org,
        Guid actorId,
        Guid cycleId,
        string eventType,
        string subject,
        string headline,
        string body,
        Guid correlationId,
        CancellationToken ct)
    {
        if (bus is null)
        {
            return;
        }

        List<OrgUserDto> users = await org.GetReportingTreeAsync(actorId, cycleId, includeAllForAdmin: true, ct);
        foreach (OrgUserDto? admin in users.Where(u =>
                     string.Equals(u.Role, AppRoles.Admin, StringComparison.OrdinalIgnoreCase) &&
                     !string.IsNullOrWhiteSpace(u.Email)))
        {
            await SendAsync(bus, admin.Email, admin.FullName, eventType, subject, headline, body, correlationId, ct);
        }
    }
}
