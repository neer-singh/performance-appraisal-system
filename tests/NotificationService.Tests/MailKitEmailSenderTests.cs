using System.Net;
using System.Net.Sockets;
using System.Text;

using FluentAssertions;

using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

using NotificationService.Services;

namespace NotificationService.Tests;

public sealed class MailKitEmailSenderTests
{
    private static MailKitEmailSender Sender(Dictionary<string, string?> settings) => new(
        new ConfigurationBuilder().AddInMemoryCollection(settings).Build(),
        NullLogger<MailKitEmailSender>.Instance);

    [Fact]
    public async Task SkipsDeliveryWhenTheRecipientIsEmpty()
    {
        // No SMTP server is configured: reaching ConnectAsync would throw.
        Func<Task> act = () => Sender(new Dictionary<string, string?> { ["Smtp:Port"] = "1" })
            .SendHtmlAsync("  ", "Nobody", "Subject", "<p>x</p>");

        await act.Should().NotThrowAsync();
    }

    [Fact]
    public async Task DeliversHtmlMailWithDefaultsAndNameFallback()
    {
        await using var smtp = new FakeSmtpServer();

        await Sender(new Dictionary<string, string?>
        {
            ["Smtp:Host"] = "127.0.0.1",
            ["Smtp:Port"] = smtp.Port.ToString()
        }).SendHtmlAsync("avery@example.com", " ", "Goals submitted", "<p>Hello</p>");

        string transcript = await smtp.TranscriptAsync();
        transcript.Should().Contain("MAIL FROM:<appraisals@internal.company.local>");
        transcript.Should().Contain("RCPT TO:<avery@example.com>");
        transcript.Should().Contain("Subject: Goals submitted");
        transcript.Should().Contain("To: \"avery@example.com\" <avery@example.com>");
        transcript.Should().NotContain("AUTH");
    }

    [Fact]
    public async Task AuthenticatesWhenCredentialsAndAnExplicitSecurityModeAreConfigured()
    {
        await using var smtp = new FakeSmtpServer();

        await Sender(new Dictionary<string, string?>
        {
            ["Smtp:Host"] = "127.0.0.1",
            ["Smtp:Port"] = smtp.Port.ToString(),
            ["Smtp:SecurityMode"] = "none",
            ["Smtp:Username"] = "mailer",
            ["Smtp:Password"] = "s3cret",
            ["Smtp:FromEmail"] = "hr@andortech.com",
            ["Smtp:FromName"] = "HR"
        }).SendHtmlAsync("avery@example.com", "Avery", "Review ready", "<p>Hi</p>");

        string transcript = await smtp.TranscriptAsync();
        transcript.Should().Contain("AUTH PLAIN");
        transcript.Should().Contain("MAIL FROM:<hr@andortech.com>");
        transcript.Should().Contain("To: Avery <avery@example.com>");
    }

    /// <summary>Minimal single-connection SMTP server: enough of RFC 5321 for MailKit to deliver one message.</summary>
    private sealed class FakeSmtpServer : IAsyncDisposable
    {
        private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
        private readonly Task<string> _session;

        public FakeSmtpServer()
        {
            _listener.Start();
            Port = ((IPEndPoint)_listener.LocalEndpoint).Port;
            _session = Task.Run(RunAsync);
        }

        public int Port { get; }

        public Task<string> TranscriptAsync() => _session.WaitAsync(TimeSpan.FromSeconds(10));

        private async Task<string> RunAsync()
        {
            var log = new StringBuilder();
            using TcpClient client = await _listener.AcceptTcpClientAsync();
            using NetworkStream stream = client.GetStream();
            using var reader = new StreamReader(stream, Encoding.ASCII);
            using var writer = new StreamWriter(stream, Encoding.ASCII) { NewLine = "\r\n", AutoFlush = true };

            await writer.WriteLineAsync("220 fake.smtp ready");
            bool inData = false;
            while (await reader.ReadLineAsync() is { } line)
            {
                log.AppendLine(line);
                if (inData)
                {
                    if (line == ".")
                    {
                        inData = false;
                        await writer.WriteLineAsync("250 queued");
                    }

                    continue;
                }

                string verb = line.Split(' ')[0].ToUpperInvariant();
                switch (verb)
                {
                    case "EHLO":
                        await writer.WriteLineAsync("250-fake.smtp");
                        await writer.WriteLineAsync("250 AUTH PLAIN");
                        break;
                    case "AUTH":
                        await writer.WriteLineAsync("235 authenticated");
                        break;
                    case "DATA":
                        inData = true;
                        await writer.WriteLineAsync("354 end with .");
                        break;
                    case "QUIT":
                        await writer.WriteLineAsync("221 bye");
                        return log.ToString();
                    default:
                        await writer.WriteLineAsync("250 ok");
                        break;
                }
            }

            return log.ToString();
        }

        public async ValueTask DisposeAsync()
        {
            _listener.Stop();
            try
            {
                await _session.WaitAsync(TimeSpan.FromSeconds(1));
            }
            catch (Exception ex) when (ex is TimeoutException or SocketException or IOException or ObjectDisposedException)
            {
                // The session already finished or was aborted by Stop(); nothing to clean up.
            }
        }
    }
}
