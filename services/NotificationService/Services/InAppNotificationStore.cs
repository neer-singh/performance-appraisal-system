using System.Collections.Concurrent;

using Microsoft.AspNetCore.SignalR;

using NotificationService.Hubs;

namespace NotificationService.Services;

public sealed record InAppNotificationDto(
    Guid Id,
    string RecipientEmail,
    string EventType,
    string Subject,
    string Headline,
    string Body,
    Guid CorrelationId,
    bool IsRead,
    DateTime CreatedAtUtc);

public sealed class InAppNotificationStore(IHubContext<NotificationHub> hubContext, ILogger<InAppNotificationStore> logger)
{
    private const int MaxPerUser = 50;
    private readonly ConcurrentDictionary<string, List<InAppNotificationDto>> _byEmail = new(StringComparer.OrdinalIgnoreCase);

    public async Task PushAsync(
        string? recipientEmail,
        string eventType,
        string subject,
        string headline,
        string body,
        Guid correlationId,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(recipientEmail))
        {
            return;
        }

        string key = recipientEmail.Trim().ToLowerInvariant();
        var item = new InAppNotificationDto(
            Guid.NewGuid(),
            key,
            eventType,
            subject,
            headline,
            body,
            correlationId,
            IsRead: false,
            DateTime.UtcNow);

        List<InAppNotificationDto> list = _byEmail.GetOrAdd(key, _ => []);
        lock (list)
        {
            list.Insert(0, item);
            if (list.Count > MaxPerUser)
            {
                list.RemoveRange(MaxPerUser, list.Count - MaxPerUser);
            }
        }

        await hubContext.Clients
            .Group($"{NotificationHub.UserGroupPrefix}{key}")
            .SendAsync("ReceiveNotification", item, ct);

        logger.LogInformation("Pushed SignalR notification '{EventType}' to {Email}", eventType, key);
    }

    public List<InAppNotificationDto> GetForUser(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return [];
        }

        string key = email.Trim().ToLowerInvariant();
        if (!_byEmail.TryGetValue(key, out List<InAppNotificationDto>? list))
        {
            return [];
        }

        lock (list)
        {
            return [.. list];
        }
    }

    public bool MarkRead(string email, Guid id)
    {
        string key = email.Trim().ToLowerInvariant();
        if (!_byEmail.TryGetValue(key, out List<InAppNotificationDto>? list))
        {
            return false;
        }

        lock (list)
        {
            int idx = list.FindIndex(n => n.Id == id);
            if (idx < 0)
            {
                return false;
            }

            list[idx] = list[idx] with { IsRead = true };
            return true;
        }
    }

    public int MarkAllRead(string email)
    {
        string key = email.Trim().ToLowerInvariant();
        if (!_byEmail.TryGetValue(key, out List<InAppNotificationDto>? list))
        {
            return 0;
        }

        int count = 0;
        lock (list)
        {
            for (int i = 0; i < list.Count; i++)
            {
                if (!list[i].IsRead)
                {
                    list[i] = list[i] with { IsRead = true };
                    count++;
                }
            }
        }
        return count;
    }
}
