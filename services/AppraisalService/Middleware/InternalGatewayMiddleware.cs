using System.Security.Cryptography;
using System.Text;

using Contracts.Security;

using Microsoft.Extensions.Primitives;

namespace AppraisalService.Middleware;

public sealed class InternalGatewayMiddleware(RequestDelegate next, IConfiguration configuration)
{
    private readonly string _expectedSecret = configuration["InternalGateway:Secret"]
                                              ?? throw new InvalidOperationException("InternalGateway:Secret missing");

    public async Task InvokeAsync(HttpContext context)
    {
        if (context.Request.Path.StartsWithSegments("/health", StringComparison.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }

        if (!context.Request.Headers.TryGetValue(InternalHeaders.GatewaySecret, out StringValues provided) ||
            !CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(provided.ToString()),
                Encoding.UTF8.GetBytes(_expectedSecret)))
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            await context.Response.WriteAsJsonAsync(new { error = "Missing or invalid internal gateway secret." });
            return;
        }

        await next(context);
    }
}
