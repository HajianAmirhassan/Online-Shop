using Shop.Domain.Settings;
using Shop.Domain.Orders;

namespace Shop.UnitTests;

public sealed class ShippingRuleTests
{
    [Fact]
    public void CityTariffs_NormalizeNames_AndRejectDuplicateLocations()
    {
        Assert.True(ShippingRule.TryParse("تهران|تهران|۹۰۰۰۰|۲ روز", out var rules));
        Assert.Equal(90_000, Assert.Single(rules).Fee);
        Assert.False(ShippingRule.TryParse("تهران|تهران|90000|2\nتهران| تهران |50000|3", out _));
        Assert.False(ShippingRule.TryParse("تهران|تهران|-1|2", out _));
        Assert.Equal(0, OrderPricing.ShippingFee(100_000, 90_000, null, PaymentMethod.CashOnDelivery));
    }
}
