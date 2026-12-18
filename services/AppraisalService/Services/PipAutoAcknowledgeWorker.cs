namespace AppraisalService.Services;

/// <summary>Every 30 minutes, acknowledges improvement plans the employee left unanswered for 48 hours.</summary>
public sealed class PipAutoAcknowledgeWorker(IServiceScopeFactory scopes, ILogger<PipAutoAcknowledgeWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        do
        {
            try
            {
                using IServiceScope scope = scopes.CreateScope();
                int count = await scope.ServiceProvider.GetRequiredService<PipService>().AutoAcknowledgeAllOverdueAsync(stoppingToken);
                if (count > 0)
                {
                    logger.LogInformation("Auto-acknowledged improvement plans for {Count} employee(s).", count);
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Improvement plan auto-acknowledge sweep failed; it will retry.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
