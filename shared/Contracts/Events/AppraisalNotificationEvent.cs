namespace Contracts.Events;

public record AppraisalNotificationEvent
{
    public Guid CorrelationId { get; init; }
    public string EventType { get; init; } = string.Empty;
    public string RecipientEmail { get; init; } = string.Empty;
    public string RecipientName { get; init; } = string.Empty;
    public string Subject { get; init; } = string.Empty;
    public string Headline { get; init; } = string.Empty;
    public string Body { get; init; } = string.Empty;
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}
