using MailKit.Net.Smtp;
using MailKit.Security;

using MimeKit;

namespace NotificationService.Services;

public interface IEmailSender
{
    Task SendHtmlAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default);
}

public sealed class MailKitEmailSender(IConfiguration configuration, ILogger<MailKitEmailSender> logger) : IEmailSender
{
    public async Task SendHtmlAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
        {
            logger.LogWarning("Skipping email '{Subject}' because recipient address is empty.", subject);
            return;
        }

        string host = configuration["Smtp:Host"] ?? "localhost";
        int port = configuration.GetValue("Smtp:Port", 1025);
        string fromEmail = configuration["Smtp:FromEmail"] ?? "appraisals@internal.company.local";
        string fromName = configuration["Smtp:FromName"] ?? "PeoplePulse Appraisals";
        string? username = configuration["Smtp:Username"];
        string? password = configuration["Smtp:Password"];
        SecureSocketOptions securityMode = Enum.TryParse(
            configuration["Smtp:SecurityMode"],
            ignoreCase: true,
            out SecureSocketOptions parsedMode)
            ? parsedMode
            : port is 465 or 587
                ? SecureSocketOptions.Auto
                : SecureSocketOptions.None;

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromEmail));
        message.To.Add(new MailboxAddress(string.IsNullOrWhiteSpace(toName) ? toEmail : toName, toEmail));
        message.Subject = subject;
        message.Body = new BodyBuilder { HtmlBody = htmlBody }.ToMessageBody();

        using var client = new SmtpClient();
        await client.ConnectAsync(host, port, securityMode, ct);
        if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(password))
        {
            await client.AuthenticateAsync(username, password, ct);
        }
        await client.SendAsync(message, ct);
        await client.DisconnectAsync(true, ct);

        logger.LogInformation("Sent email '{Subject}' to {Recipient}", subject, toEmail);
    }
}
