using ApiGateway.Security;

using FluentAssertions;

namespace ApiGateway.Tests;

public class LoginThrottleTests
{
    [Fact]
    public void PausesANameAfterTenWrongPasswordsAndForgetsOnSuccess()
    {
        var throttle = new LoginThrottle();
        for (int i = 0; i < 9; i++)
        {
            throttle.Failed("asha@example.test");
        }

        throttle.IsPaused("asha@example.test").Should().BeFalse();
        throttle.Failed("asha@example.test");
        throttle.IsPaused("asha@example.test").Should().BeTrue();
        throttle.IsPaused("ravi@example.test").Should().BeFalse();
        throttle.Succeeded("asha@example.test");
        throttle.IsPaused("asha@example.test").Should().BeFalse();
    }
}
