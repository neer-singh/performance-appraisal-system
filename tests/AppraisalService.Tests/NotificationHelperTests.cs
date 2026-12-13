using AppraisalService.Services;

using Contracts.Events;
using Contracts.Security;

using FluentAssertions;

using MassTransit;

namespace AppraisalService.Tests;

public class NotificationHelperTests
{
    private static OrgUserDto User(string role, string email, string name = "Person") =>
        new(Guid.NewGuid(), "EMP", name, email, "Role", Guid.NewGuid(), "Eng", null, null, null, null, null, role);

    [Fact]
    public async Task SendSkipsWithoutBusOrRecipientAndFallsBackToEmailForName()
    {
        var bus = new CapturingBus();

        await NotificationHelper.SendAsync(null, "a@b.com", "A", "E", "S", "H", "B", Guid.NewGuid(), CancellationToken.None);
        await NotificationHelper.SendAsync(bus, "  ", "A", "E", "S", "H", "B", Guid.NewGuid(), CancellationToken.None);
        bus.Events.Should().BeEmpty();

        await NotificationHelper.SendAsync(bus, " a@b.com ", " ", "E", "S", "H", "B", Guid.NewGuid(), CancellationToken.None);
        AppraisalNotificationEvent sent = bus.Events.Should().ContainSingle().Subject;
        sent.RecipientEmail.Should().Be("a@b.com");
        sent.RecipientName.Should().Be("a@b.com");
    }

    [Fact]
    public async Task NotifyAdminsTargetsOnlyAdminsWithAnEmail()
    {
        var bus = new CapturingBus();
        var org = new TreeOrg(
        [
            User(AppRoles.Admin, "admin@andortech.com", "Prangya"),
            User("admin", " "),
            User(AppRoles.Manager, "manager@andortech.com"),
            User(AppRoles.Employee, "employee@andortech.com")
        ]);

        await NotificationHelper.NotifyAdminsAsync(null, org, Guid.NewGuid(), Guid.NewGuid(), "E", "S", "H", "B", Guid.NewGuid(), CancellationToken.None);
        org.TreeCalls.Should().Be(0);

        await NotificationHelper.NotifyAdminsAsync(bus, org, Guid.NewGuid(), Guid.NewGuid(), "E", "S", "H", "B", Guid.NewGuid(), CancellationToken.None);
        AppraisalNotificationEvent sent = bus.Events.Should().ContainSingle().Subject;
        sent.RecipientEmail.Should().Be("admin@andortech.com");
        sent.RecipientName.Should().Be("Prangya");
    }

    private sealed class TreeOrg(List<OrgUserDto> tree) : IOrgClient
    {
        public int TreeCalls { get; private set; }

        public Task<List<OrgUserDto>> GetReportingTreeAsync(Guid actorId, Guid cycleId, bool includeAllForAdmin, CancellationToken ct = default)
        {
            TreeCalls++;
            return Task.FromResult(tree);
        }

        public Task<OrgUserDto?> GetUserAsync(Guid userId, CancellationToken ct = default) => throw new NotSupportedException();
        public Task<OrgCycleDto?> GetCycleAsync(Guid cycleId, CancellationToken ct = default) => throw new NotSupportedException();
        public Task<OrgDepartmentDto?> GetDepartmentAsync(Guid departmentId, CancellationToken ct = default) => throw new NotSupportedException();
        public Task<CanManageDto> CanManageAsync(Guid managerId, Guid employeeId, Guid cycleId, CancellationToken ct = default) =>
            throw new NotSupportedException();
    }

    private sealed class CapturingBus : IPublishEndpoint
    {
        public List<AppraisalNotificationEvent> Events { get; } = [];

        public Task Publish<T>(T message, CancellationToken cancellationToken = default) where T : class
        {
            if (message is AppraisalNotificationEvent e)
            {
                Events.Add(e);
            }

            return Task.CompletedTask;
        }

        public ConnectHandle ConnectPublishObserver(IPublishObserver observer) => throw new NotSupportedException();
        public Task Publish<T>(T message, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class => throw new NotSupportedException();
        public Task Publish<T>(T message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class => throw new NotSupportedException();
        public Task Publish(object message, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task Publish(object message, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task Publish(object message, Type messageType, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task Publish(object message, Type messageType, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task Publish<T>(object values, CancellationToken cancellationToken = default) where T : class => throw new NotSupportedException();
        public Task Publish<T>(object values, IPipe<PublishContext<T>> publishPipe, CancellationToken cancellationToken = default) where T : class => throw new NotSupportedException();
        public Task Publish<T>(object values, IPipe<PublishContext> publishPipe, CancellationToken cancellationToken = default) where T : class => throw new NotSupportedException();
    }
}
