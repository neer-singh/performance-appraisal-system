using Microsoft.Extensions.Options;

namespace OrgService.Directory;

/// <summary>
/// Runs an Apply sync on a fixed interval when <c>DirectorySync:Enabled</c> and <c>DirectorySync:ScheduleEnabled</c> are true.
/// A run with missing managers is recorded as Blocked rather than applied.
/// </summary>
public sealed class DirectorySyncScheduler(
    IServiceScopeFactory scopeFactory,
    IOptions<DirectorySyncOptions> options,
    ILogger<DirectorySyncScheduler> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        DirectorySyncOptions settings = options.Value;
        if (!settings.Enabled || !settings.ScheduleEnabled || !settings.IsConfigured)
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromHours(Math.Clamp(settings.ScheduleIntervalHours, 1, 168)));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await RunOnceAsync(stoppingToken);
        }
    }

    internal async Task RunOnceAsync(CancellationToken ct)
    {
        try
        {
            using IServiceScope scope = scopeFactory.CreateScope();
            DirectorySyncService sync = scope.ServiceProvider.GetRequiredService<DirectorySyncService>();
            await sync.RunAsync(DirectorySyncModes.Apply, allowMissingManagers: false, actorId: null, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Scheduled directory sync failed.");
        }
    }
}
