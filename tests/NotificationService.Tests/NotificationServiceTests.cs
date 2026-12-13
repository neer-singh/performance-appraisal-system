using Contracts.Events;

using FluentAssertions;

using MassTransit;

using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;

using Moq;

using NotificationService.Consumers;
using NotificationService.Hubs;
using NotificationService.Services;

namespace NotificationService.Tests;

public sealed class NotificationServiceTests
{
    [Fact]
    public async Task PushAsync_NormalizesRecipientAndSendsNotificationToUserGroup()
    {
        var fixture = new StoreFixture();
        using var cancellation = new CancellationTokenSource();

        await fixture.Store.PushAsync("  USER@Example.COM ", "GoalSubmitted", "Subject", "Headline", "Body", Guid.NewGuid(), cancellation.Token);

        InAppNotificationDto notification = fixture.Store.GetForUser("user@example.com").Should().ContainSingle().Which;
        notification.RecipientEmail.Should().Be("user@example.com");
        notification.IsRead.Should().BeFalse();
        fixture.Clients.Verify(x => x.Group("user:user@example.com"), Times.Once);
        fixture.Proxy.Verify(
            x => x.SendCoreAsync(
                "ReceiveNotification",
                It.Is<object?[]>(args => args.Length == 1 && ReferenceEquals(args[0], notification)),
                cancellation.Token),
            Times.Once);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task PushAsync_IgnoresBlankRecipient(string? email)
    {
        var fixture = new StoreFixture();

        await fixture.Store.PushAsync(email, "event", "subject", "headline", "body", Guid.NewGuid());

        fixture.Store.GetForUser("user@example.com").Should().BeEmpty();
        fixture.Clients.Verify(x => x.Group(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Store_MarksOneOrAllNotificationsReadAndKeepsNewestFifty()
    {
        var fixture = new StoreFixture();
        for (int i = 0; i < 52; i++)
        {
            var correlationId = Guid.NewGuid();
            await fixture.Store.PushAsync("user@example.com", "event", "subject", $"Headline {i}", "body", correlationId);
        }

        List<InAppNotificationDto> notifications = fixture.Store.GetForUser(" USER@example.com ");
        notifications.Should().HaveCount(50);
        notifications[0].Headline.Should().Be("Headline 51");
        notifications[^1].Headline.Should().Be("Headline 2");
        fixture.Store.MarkRead("user@example.com", notifications[0].Id).Should().BeTrue();
        fixture.Store.MarkRead("user@example.com", Guid.NewGuid()).Should().BeFalse();
        fixture.Store.MarkRead("missing@example.com", notifications[0].Id).Should().BeFalse();
        fixture.Store.MarkAllRead("user@example.com").Should().Be(49);
        fixture.Store.MarkAllRead("user@example.com").Should().Be(0);
        fixture.Store.MarkAllRead("missing@example.com").Should().Be(0);
        fixture.Store.GetForUser("user@example.com").Should().OnlyContain(x => x.IsRead);
        fixture.Store.GetForUser(" ").Should().BeEmpty();
    }

    [Fact]
    public async Task GoalSubmittedConsumer_FallsBackToEmployeeAndStoresNotification()
    {
        var fixture = new StoreFixture();
        var emailSender = new Mock<IEmailSender>();
        var consumer = new GoalSubmittedConsumer(emailSender.Object, fixture.Store);
        var message = new GoalSubmittedEvent
        {
            CorrelationId = Guid.NewGuid(),
            EmployeeName = "Avery",
            EmployeeEmail = "avery@example.com",
            CycleName = "FY 2026",
            KraCount = 3,
            TotalWeightage = 100m,
        };

        await consumer.Consume(Context(message));

        InAppNotificationDto notification = fixture.Store.GetForUser(message.EmployeeEmail).Should().ContainSingle().Which;
        notification.Subject.Should().Contain("Avery");
        notification.Body.Should().Contain("3 KRA(s)");
        emailSender.Verify(
            x => x.SendHtmlAsync(
                message.EmployeeEmail,
                message.EmployeeName,
                notification.Subject,
                It.Is<string>(html => html.Contains("Avery") && html.Contains("100.00%")),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task GoalReviewedConsumer_EncodesCommentAndUsesChangesRequestedLabel()
    {
        var fixture = new StoreFixture();
        var emailSender = new Mock<IEmailSender>();
        var consumer = new GoalReviewedConsumer(emailSender.Object, fixture.Store);
        var message = new GoalReviewedEvent
        {
            CorrelationId = Guid.NewGuid(),
            EmployeeName = "Avery",
            EmployeeEmail = "avery@example.com",
            ReviewerName = "Morgan",
            CycleName = "FY 2026",
            Decision = "ChangesRequested",
            Comment = "<script>alert(1)</script>",
        };

        await consumer.Consume(Context(message));

        InAppNotificationDto notification = fixture.Store.GetForUser(message.EmployeeEmail).Should().ContainSingle().Which;
        notification.Subject.Should().Contain("Changes Requested");
        notification.Body.Should().Contain(message.Comment);
        emailSender.Verify(
            x => x.SendHtmlAsync(
                message.EmployeeEmail,
                message.EmployeeName,
                notification.Subject,
                It.Is<string>(html => html.Contains("&lt;script&gt;") && !html.Contains("<script>")),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task GoalReviewedConsumer_OmitsBlankCommentForApprovedGoals()
    {
        var fixture = new StoreFixture();
        var emailSender = new Mock<IEmailSender>();
        var consumer = new GoalReviewedConsumer(emailSender.Object, fixture.Store);
        var message = new GoalReviewedEvent
        {
            CorrelationId = Guid.NewGuid(),
            EmployeeName = "Avery",
            EmployeeEmail = "avery@example.com",
            ReviewerName = "Morgan",
            CycleName = "FY 2026",
            Decision = "Approved",
            Comment = " ",
        };

        await consumer.Consume(Context(message));

        InAppNotificationDto notification = fixture.Store.GetForUser(message.EmployeeEmail).Should().ContainSingle().Which;
        notification.Subject.Should().Contain("Approved");
        notification.Body.Should().NotContain("Note:");
        emailSender.Verify(
            x => x.SendHtmlAsync(
                message.EmployeeEmail,
                message.EmployeeName,
                notification.Subject,
                It.Is<string>(html => !html.Contains("<blockquote")),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task GoalUnlockedConsumer_SendsReasonInNotificationAndEncodedEmail()
    {
        var fixture = new StoreFixture();
        var emailSender = new Mock<IEmailSender>();
        var consumer = new GoalUnlockedConsumer(emailSender.Object, fixture.Store);
        var message = new GoalUnlockedEvent
        {
            CorrelationId = Guid.NewGuid(),
            EmployeeName = "Avery",
            EmployeeEmail = "avery@example.com",
            UnlockedByHrName = "Morgan",
            CycleName = "FY 2026",
            Reason = "<urgent>",
        };

        await consumer.Consume(Context(message));

        fixture.Store.GetForUser(message.EmployeeEmail).Should().ContainSingle()
            .Which.Body.Should().Contain(message.Reason);
        emailSender.Verify(
            x => x.SendHtmlAsync(
                message.EmployeeEmail,
                message.EmployeeName,
                It.Is<string>(subject => subject.Contains("unlocked")),
                It.Is<string>(html => html.Contains("&lt;urgent&gt;")),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task AppraisalNotificationConsumer_EncodesContentAndFallsBackToEmailAsName()
    {
        var fixture = new StoreFixture();
        var emailSender = new Mock<IEmailSender>();
        var consumer = new AppraisalNotificationConsumer(emailSender.Object, fixture.Store);
        var message = new AppraisalNotificationEvent
        {
            CorrelationId = Guid.NewGuid(),
            EventType = "Milestone",
            RecipientEmail = "avery@example.com",
            RecipientName = " ",
            Subject = "Subject",
            Headline = "<headline>",
            Body = "<body>",
        };

        await consumer.Consume(Context(message));

        fixture.Store.GetForUser(message.RecipientEmail).Should().ContainSingle()
            .Which.Headline.Should().Be(message.Headline);
        emailSender.Verify(
            x => x.SendHtmlAsync(
                message.RecipientEmail,
                message.RecipientEmail,
                message.Subject,
                It.Is<string>(html => html.Contains("&lt;headline&gt;") && html.Contains("&lt;body&gt;")),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    private static ConsumeContext<T> Context<T>(T message) where T : class
    {
        var context = new Mock<ConsumeContext<T>>();
        context.SetupGet(x => x.Message).Returns(message);
        return context.Object;
    }

    private sealed class StoreFixture
    {
        public Mock<IHubClients> Clients { get; } = new();
        public Mock<IClientProxy> Proxy { get; } = new();
        public InAppNotificationStore Store { get; }

        public StoreFixture()
        {
            Clients.Setup(x => x.Group(It.IsAny<string>())).Returns(Proxy.Object);
            Proxy
                .Setup(x => x.SendCoreAsync(It.IsAny<string>(), It.IsAny<object?[]>(), It.IsAny<CancellationToken>()))
                .Returns(Task.CompletedTask);
            var hub = new Mock<IHubContext<NotificationHub>>();
            hub.SetupGet(x => x.Clients).Returns(Clients.Object);
            Store = new InAppNotificationStore(hub.Object, Mock.Of<ILogger<InAppNotificationStore>>());
        }
    }
}
