using Microsoft.AspNetCore.SignalR;

namespace NotificationService.Hubs;

public sealed class NotificationHub : Hub
{
    public const string UserGroupPrefix = "user:";

    public override async Task OnConnectedAsync()
    {
        HttpContext? httpContext = Context.GetHttpContext();
        string? email = httpContext?.Request.Headers["X-User-Email"].ToString().Trim().ToLowerInvariant();
        if (!string.IsNullOrWhiteSpace(email))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"{UserGroupPrefix}{email}");
        }

        await base.OnConnectedAsync();
    }
}
