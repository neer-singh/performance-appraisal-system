namespace Contracts.Security;

public static class InternalHeaders
{
    public const string GatewaySecret = "X-Internal-Gateway-Secret";
    public const string UserId = "X-User-Id";
    public const string UserRoles = "X-User-Roles";
    public const string UserPermissions = "X-User-Permissions";
    public const string UserEmail = "X-User-Email";
    public const string UserName = "X-User-Name";
    public const string CorrelationId = "X-Correlation-Id";
    public const string DevUserId = "X-Dev-User-Id";
}

public static class AppRoles
{
    public const string Employee = "Employee";
    public const string Manager = "Manager";
    public const string Admin = "Admin";
    public const string Pending = "Pending";
}
