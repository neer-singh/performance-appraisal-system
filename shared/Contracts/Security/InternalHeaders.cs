namespace Contracts.Security;

public static class InternalHeaders
{
    public const string GatewaySecret = "X-Internal-Gateway-Secret";
    public const string UserId = "X-User-Id";
    public const string UserRoles = "X-User-Roles";
    public const string UserEmail = "X-User-Email";
    public const string UserName = "X-User-Name";
    public const string CorrelationId = "X-Correlation-Id";
    public const string DevUserId = "X-Dev-User-Id";
}

public static class AppRoles
{
    public const string Employee = "Employee";
    public const string L1Manager = "L1Manager";
    public const string L2Manager = "L2Manager";
    public const string Hr = "HR";
}
