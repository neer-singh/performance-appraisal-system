using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using Contracts.Events;
using Contracts.Security;

using FluentAssertions;

using MassTransit;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Connections.Features;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

using Moq;

using NotificationService.Consumers;
using NotificationService.Hubs;
using NotificationService.Services;

namespace NotificationService.Tests;

public sealed class NotificationApiFactory(
    string environmentName = "Development",
    string secret = "test-gateway-secret") : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environmentName);
        builder.UseSetting("InternalGateway:Secret", secret);
        builder.UseSetting("RabbitMq:Host", "localhost");
        builder.UseSetting("RabbitMq:Username", "guest");
        builder.UseSetting("RabbitMq:Password", "guest");
        builder.ConfigureAppConfiguration((_, cfg) => cfg.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["InternalGateway:Secret"] = secret,
            ["RabbitMq:Host"] = "localhost",
            ["RabbitMq:Username"] = "guest",
            ["RabbitMq:Password"] = "guest"
        }));
        builder.ConfigureTestServices(services =>
        {
            List<ServiceDescriptor> massTransitDescriptors = [.. services.Where(d => d.ServiceType.Namespace?.StartsWith("MassTransit", StringComparison.Ordinal) == true)];
            foreach (ServiceDescriptor descriptor in massTransitDescriptors)
            {
                services.Remove(descriptor);
            }

            services.AddMassTransitTestHarness();
        });
    }
}

public class NotificationServiceIntegrationTests
{
    private const string ValidSecret = "test-gateway-secret";

    [Fact]
    public async Task HealthAndGatewaySecretAndInboxEndpointsWorkEndToEnd()
    {
        await using var factory = new NotificationApiFactory();
        HttpClient client = factory.CreateClient();

        HttpResponseMessage health = await client.GetAsync("/health");
        health.StatusCode.Should().Be(HttpStatusCode.OK);

        // Missing/wrong gateway secret returns 401
        (await client.GetAsync("/api/notifications/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        var wrongSecret = new HttpRequestMessage(HttpMethod.Get, "/api/notifications/me");
        wrongSecret.Headers.Add(InternalHeaders.GatewaySecret, "wrong");
        (await client.SendAsync(wrongSecret)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Missing X-User-Email returns 401
        var noEmail = new HttpRequestMessage(HttpMethod.Get, "/api/notifications/me");
        noEmail.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        (await client.SendAsync(noEmail)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Seed a notification via store and test /me, /read, /read-all
        InAppNotificationStore store = factory.Services.GetRequiredService<InAppNotificationStore>();
        await store.PushAsync("aarav@andortech.com", "GoalSubmitted", "Subject", "Headline", "Body", Guid.NewGuid());

        var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/notifications/me");
        meReq.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        meReq.Headers.Add(InternalHeaders.UserEmail, "aarav@andortech.com");
        HttpResponseMessage meResp = await client.SendAsync(meReq);
        meResp.StatusCode.Should().Be(HttpStatusCode.OK);
        JsonElement meJson = await meResp.Content.ReadFromJsonAsync<JsonElement>();
        meJson.GetProperty("unreadCount").GetInt32().Should().Be(1);
        Guid notifId = meJson.GetProperty("items")[0].GetProperty("id").GetGuid();

        var readReq = new HttpRequestMessage(HttpMethod.Post, $"/api/notifications/{notifId}/read");
        readReq.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        readReq.Headers.Add(InternalHeaders.UserEmail, "aarav@andortech.com");
        (await client.SendAsync(readReq)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var missingReadReq = new HttpRequestMessage(HttpMethod.Post, $"/api/notifications/{Guid.NewGuid()}/read");
        missingReadReq.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        missingReadReq.Headers.Add(InternalHeaders.UserEmail, "aarav@andortech.com");
        (await client.SendAsync(missingReadReq)).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Missing X-User-Email on /read and /read-all returns 401
        var noEmailRead = new HttpRequestMessage(HttpMethod.Post, $"/api/notifications/{notifId}/read");
        noEmailRead.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        (await client.SendAsync(noEmailRead)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var noEmailReadAll = new HttpRequestMessage(HttpMethod.Post, "/api/notifications/read-all");
        noEmailReadAll.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        (await client.SendAsync(noEmailReadAll)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        await store.PushAsync("aarav@andortech.com", "GoalReviewed", "Subject 2", "Headline 2", "Body 2", Guid.NewGuid());
        var readAllReq = new HttpRequestMessage(HttpMethod.Post, "/api/notifications/read-all");
        readAllReq.Headers.Add(InternalHeaders.GatewaySecret, ValidSecret);
        readAllReq.Headers.Add(InternalHeaders.UserEmail, "aarav@andortech.com");
        HttpResponseMessage readAllResp = await client.SendAsync(readAllReq);
        readAllResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await readAllResp.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("marked").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task ProductionStartupRejectsWeakGatewaySecret()
    {
        await using var missingFactory = new NotificationApiFactory("Development", "");
        Action missingAct = () => missingFactory.CreateClient();
        missingAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*must be configured*");

        await using var weakFactory = new NotificationApiFactory("Production", "short");
        Action act = () => weakFactory.CreateClient();
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*32 characters*");

        await using var placeholderFactory = new NotificationApiFactory("Production", "REPLACE_WITH_REAL_SECRET_AT_LEAST_32_CHARS");
        Action placeholderAct = () => placeholderFactory.CreateClient();
        placeholderAct.Should().Throw<InvalidOperationException>()
            .WithMessage("*32 characters*");

        await using var strongFactory = new NotificationApiFactory("Production", "strong-production-secret-32-chars-minimum!");
        HttpClient client = strongFactory.CreateClient();
        (await client.GetAsync("/health")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task EmailSenderHubAndConsumerFallbacksCoverEdgeBranches()
    {
        IConfiguration cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Smtp:Host"] = "127.0.0.1",
            ["Smtp:Port"] = "1"
        }).Build();
        var sender = new MailKitEmailSender(cfg, NullLogger<MailKitEmailSender>.Instance);

        await sender.SendHtmlAsync("", "No Email", "Subj", "<p>Body</p>");
        Func<Task> smtpAttempt = async () => await sender.SendHtmlAsync("user@andortech.com", "", "Subj", "<p>Body</p>");
        await smtpAttempt.Should().ThrowAsync<Exception>();
        Func<Task> namedAttempt = async () => await sender.SendHtmlAsync("user@andortech.com", "User Name", "Subj", "<p>Body</p>");
        await namedAttempt.Should().ThrowAsync<Exception>();

        var hubClients = new Mock<IHubClients>();
        hubClients.Setup(c => c.Group(It.IsAny<string>())).Returns(Mock.Of<IClientProxy>());
        var hubContext = new Mock<IHubContext<NotificationHub>>();
        hubContext.Setup(h => h.Clients).Returns(hubClients.Object);

        var store = new InAppNotificationStore(hubContext.Object, NullLogger<InAppNotificationStore>.Instance);
        var emailMock = new Mock<IEmailSender>();

        var goalSub = new GoalSubmittedConsumer(emailMock.Object, store);
        var subCtx = new Mock<ConsumeContext<GoalSubmittedEvent>>();
        subCtx.Setup(x => x.Message).Returns(new GoalSubmittedEvent
        {
            CorrelationId = Guid.NewGuid(),
            CycleId = Guid.NewGuid(),
            CycleName = "Cycle",
            GoalPlanId = Guid.NewGuid(),
            EmployeeId = Guid.NewGuid(),
            EmployeeName = "Emp Name",
            EmployeeEmail = "emp@andortech.com",
            L1ManagerId = Guid.NewGuid(),
            L1ManagerName = "",
            L1ManagerEmail = null,
            KraCount = 2,
            TotalWeightage = 100m
        });
        subCtx.Setup(x => x.CancellationToken).Returns(CancellationToken.None);
        await goalSub.Consume(subCtx.Object);

        subCtx.Setup(x => x.Message).Returns(new GoalSubmittedEvent
        {
            CorrelationId = Guid.NewGuid(),
            CycleId = Guid.NewGuid(),
            CycleName = "Cycle",
            GoalPlanId = Guid.NewGuid(),
            EmployeeId = Guid.NewGuid(),
            EmployeeName = "Emp Name",
            EmployeeEmail = "emp@andortech.com",
            L1ManagerId = Guid.NewGuid(),
            L1ManagerName = "Kavita Rao",
            L1ManagerEmail = "kavita@andortech.com",
            KraCount = 2,
            TotalWeightage = 100m
        });
        await goalSub.Consume(subCtx.Object);

        var appNote = new AppraisalNotificationConsumer(emailMock.Object, store);
        var appCtx = new Mock<ConsumeContext<AppraisalNotificationEvent>>();
        appCtx.Setup(x => x.Message).Returns(new AppraisalNotificationEvent
        {
            CorrelationId = Guid.NewGuid(),
            EventType = "Calibrated",
            RecipientEmail = "user@andortech.com",
            RecipientName = "",
            Subject = "Subj",
            Headline = "Head",
            Body = "Body"
        });
        appCtx.Setup(x => x.CancellationToken).Returns(CancellationToken.None);
        await appNote.Consume(appCtx.Object);

        var httpCtx = new DefaultHttpContext();
        httpCtx.Request.Headers["X-User-Email"] = "User@AndorTech.COM";
        var httpFeature = new Mock<IHttpContextFeature>();
        httpFeature.Setup(f => f.HttpContext).Returns(httpCtx);
        var features = new FeatureCollection();
        features.Set(httpFeature.Object);

        var callerCtx = new Mock<HubCallerContext>();
        callerCtx.Setup(c => c.ConnectionId).Returns("conn-1");
        callerCtx.Setup(c => c.Features).Returns(features);
        var groups = new Mock<IGroupManager>();

        using var hub = new NotificationHub { Context = callerCtx.Object, Groups = groups.Object };
        await hub.OnConnectedAsync();
        groups.Verify(g => g.AddToGroupAsync("conn-1", "user:user@andortech.com", default), Times.Once);

        callerCtx.Setup(c => c.Features).Returns(new FeatureCollection());
        await hub.OnConnectedAsync();
    }
}
