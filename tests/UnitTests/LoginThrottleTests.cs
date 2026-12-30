using Microsoft.Extensions.Configuration;
using Shop.Infrastructure.Accounts;

namespace Shop.UnitTests;

public class LoginThrottleTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public void LimitsAttemptsPerName_AndForgetsNamesNobodyTriedLately()
    {
        var clock = new Clock();
        var throttle = new LoginThrottle(new ConfigurationBuilder().Build(), clock);
        Assert.All(Enumerable.Range(0, 5), _ => Assert.True(throttle.TryAcquire("owner")));
        Assert.False(throttle.TryAcquire(" OWNER "));
        foreach (var i in Enumerable.Range(0, 100))
        {
            throttle.TryAcquire($"made-up-{i}");
        }

        clock.Now += TimeSpan.FromSeconds(61);
        Assert.True(throttle.TryAcquire("owner"));
        Assert.Equal(1, throttle.Tracked);
    }
}
