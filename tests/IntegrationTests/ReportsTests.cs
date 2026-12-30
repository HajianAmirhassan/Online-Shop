using Microsoft.EntityFrameworkCore;
using Shop.Application.Admin;

namespace Shop.IntegrationTests;

public sealed record ReportsSummaryBody(
    long Revenue, long ShippingCollected, long CostOfGoods, long GrossProfit, decimal MarginPercent,
    int OrderCount, long AverageOrderValue, int OrdersWithoutCost, int ItemsWithoutCost);

public sealed record ReportsDailyBody(DateTime Date, long Revenue, long Profit, int OrderCount);

public sealed record ReportsProductBody(int ProductId, string ProductName, string Slug, long Revenue, long Profit);

public sealed record ReportsBody(
    DateTime FromUtc, DateTime ToUtc, ReportsSummaryBody Summary, ReportsDailyBody[] Daily,
    ReportsProductBody[] TopByRevenue, ReportsProductBody[] TopByProfit);

/// <summary>
/// F2 (docs/19): the worked example in the task's own report comes straight from this test. Counted statuses
/// (confirmed/shipped/delivered) only; a cost-less line is skipped from cost/profit, never treated as free.
/// </summary>
public sealed class ReportsTests(ApiFixture fixture) : StoreTestBase(fixture)
{
    private const string Url = "/api/v1/admin/reports";

    private async Task<int> VariantWithCostAsync(HttpClient admin, long price, long? cost)
    {
        var id = await CreateVariantAsync(admin, price, 100);
        if (cost is not null)
        {
            await Fixture.WithDbAsync(async db => await db.ProductVariants.Where(v => v.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(v => v.CostPrice, cost)));
        }

        return id;
    }

    private Task SetCreatedAsync(int orderId, DateTime createdUtc) =>
        Fixture.WithDbAsync(async db => await db.Orders.Where(o => o.Id == orderId)
            .ExecuteUpdateAsync(s => s.SetProperty(o => o.CreatedAtUtc, createdUtc)));

    [Fact]
    public async Task StoreActivity_ReportsEventsAndCatalogSearches_ExcludingPhoneNumbers()
    {
        var admin = await LoginAdminAsync();
        var shopper = NewShopper();
        var from = DateTime.UtcNow.AddMinutes(-1);
        var to = from.AddMinutes(2);
        var url = $"{Url}/activity?from={from:O}&to={to:O}";
        var before = await GetOkAsync<ShopActivityReport>(admin, url);
        const string term = "چراغ بدون نتیجه آزمایشی";

        foreach (var request in new[]
        {
            new ShopActivityRequest("productView"), new ShopActivityRequest("addToCart"),
            new ShopActivityRequest("checkoutStart"), new ShopActivityRequest("emptySearch", term),
            new ShopActivityRequest("emptySearch", term), new ShopActivityRequest("emptySearch", "09123456789"),
        })
        {
            var response = await shopper.SendAsync(HttpMethod.Post, "/api/v1/store/activity", request);
            Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        }

        var after = await GetOkAsync<ShopActivityReport>(admin, url);
        Assert.Equal(before.ProductViews + 1, after.ProductViews);
        Assert.Equal(before.AddToCart + 1, after.AddToCart);
        Assert.Equal(before.CheckoutStarts + 1, after.CheckoutStarts);
        Assert.Equal((before.EmptySearches.SingleOrDefault(x => x.Term == term)?.Count ?? 0) + 2,
            after.EmptySearches.Single(x => x.Term == term).Count);
        Assert.DoesNotContain(after.EmptySearches, x => x.Term.Contains("09123456789"));
    }

    [Fact]
    public async Task Summary_DailySeries_AndTop10_MatchAHandComputedWorkedExample()
    {
        var admin = await LoginAdminAsync();

        // Variant A: cost known (50,000). Variant B: no cost price yet.
        var variantA = await VariantWithCostAsync(admin, 100_000, 50_000);
        var variantB = await VariantWithCostAsync(admin, 80_000, null);

        // Day 1 (Tehran), 08:00 local = 04:30 UTC. Order 1: 2x A, confirmed. Revenue 200,000, cost 100,000.
        var day1Utc = new DateTime(2026, 6, 1, 4, 30, 0, DateTimeKind.Utc);
        var shopper1 = NewShopper();
        await shopper1.AddAsync(variantA, 2);
        var placed1 = await PlaceOkAsync(shopper1);
        var order1 = await OrderIdAsync(placed1.Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{order1}/status", new { status = "confirmed" });
        await SetCreatedAsync(order1, day1Utc);

        // Same day: order 2, 1x B (no cost), confirmed. Revenue 80,000, no cost counted.
        var shopper2 = NewShopper();
        await shopper2.AddAsync(variantB, 1);
        var placed2 = await PlaceOkAsync(shopper2);
        var order2 = await OrderIdAsync(placed2.Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{order2}/status", new { status = "confirmed" });
        await SetCreatedAsync(order2, day1Utc.AddHours(2));

        // Same day: order 3, 1x A, left pending — never counted.
        var shopper3 = NewShopper();
        await shopper3.AddAsync(variantA, 1);
        var placed3 = await PlaceOkAsync(shopper3);
        await SetCreatedAsync(await OrderIdAsync(placed3.Number), day1Utc);

        // Same day: order 4, 1x A, confirmed then cancelled — never counted.
        var shopper4 = NewShopper();
        await shopper4.AddAsync(variantA, 1);
        var placed4 = await PlaceOkAsync(shopper4);
        var order4 = await OrderIdAsync(placed4.Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{order4}/status", new { status = "confirmed" });
        var cancelledOrder4 = await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{order4}/cancel");
        Assert.Equal("cancelled", cancelledOrder4.Order.Status);
        await SetCreatedAsync(order4, day1Utc);

        // The Tehran day 2026-06-01 is [2026-05-31 20:30 UTC, 2026-06-01 20:30 UTC).
        var fromUtc = new DateTime(2026, 5, 31, 20, 30, 0, DateTimeKind.Utc);
        var toUtc = new DateTime(2026, 6, 1, 20, 30, 0, DateTimeKind.Utc);
        var report = await GetOkAsync<ReportsBody>(admin, $"{Url}?from={fromUtc:O}&to={toUtc:O}");

        Assert.Equal(2, report.Summary.OrderCount); // only the two confirmed orders
        Assert.Equal(280_000, report.Summary.Revenue); // 200,000 + 80,000
        Assert.Equal(0, report.Summary.ShippingCollected); // Cash-on-delivery orders ship free.
        Assert.Equal(100_000, report.Summary.CostOfGoods); // only order 1's known-cost line
        Assert.Equal(100_000, report.Summary.GrossProfit); // order 1 only: 200,000 − 100,000
        Assert.Equal(50m, report.Summary.MarginPercent); // 100,000 / 200,000
        Assert.Equal(140_000, report.Summary.AverageOrderValue); // (200,000 + 80,000) / 2; COD shipping is free.
        Assert.Equal(1, report.Summary.OrdersWithoutCost);
        Assert.Equal(1, report.Summary.ItemsWithoutCost);

        var day = Assert.Single(report.Daily);
        Assert.Equal(new DateTime(2026, 6, 1), day.Date);
        Assert.Equal(280_000, day.Revenue);
        Assert.Equal(100_000, day.Profit); // order 2's line has no known cost, so it adds 0 to profit, not its full revenue
        Assert.Equal(report.Summary.GrossProfit, day.Profit); // the card and the chart agree
        Assert.Equal(2, day.OrderCount);

        Assert.Equal(2, report.TopByRevenue.Length);
        Assert.Equal(200_000, report.TopByRevenue[0].Revenue); // product A first
        Assert.Equal(80_000, report.TopByRevenue[1].Revenue); // product B second

        Assert.Equal(100_000, report.TopByProfit[0].Profit); // product A
        Assert.Equal(0, report.TopByProfit[1].Profit); // product B: no cost-known line, 0 - never treated as negative or guessed
    }

    private sealed record DashboardCosts(DashboardReportsDto Reports);

    [Fact]
    public async Task Dashboard_SaysHowMuchTheMonthsProfitLeavesOut()
    {
        var admin = await LoginAdminAsync();
        var before = (await GetOkAsync<DashboardCosts>(admin, "/api/v1/admin/dashboard")).Reports;
        var shopper = NewShopper();
        await shopper.AddAsync(await VariantWithCostAsync(admin, 80_000, null), 1);
        await shopper.AddAsync(await VariantWithCostAsync(admin, 100_000, 60_000), 1);
        var id = await OrderIdAsync((await PlaceOkAsync(shopper)).Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{id}/status", new { status = "confirmed" });

        var after = (await GetOkAsync<DashboardCosts>(admin, "/api/v1/admin/dashboard")).Reports;
        Assert.Equal(before.MonthOrdersWithoutCost + 1, after.MonthOrdersWithoutCost);
        Assert.Equal(before.MonthItemsWithoutCost + 1, after.MonthItemsWithoutCost);
        Assert.Equal(before.MonthProfit + 40_000, after.MonthProfit);
    }

    [Fact]
    public async Task Breakdown_GroupsCountedOrders_AndFindsReturningCustomersAndUnsoldStock()
    {
        var admin = await LoginAdminAsync();
        var sold = await CreateVariantAsync(admin, 100_000, 100);
        // The most valuable stock of the whole catalog, so it is in the top ten whatever other tests created.
        var unsold = await CreateVariantAsync(admin, 900_000_000_000, 900_000);
        await Fixture.WithDbAsync(async db => await db.Products.Where(p => p.Variants.Any(v => v.Id == sold || v.Id == unsold))
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.CreatedAtUtc, new DateTime(2025, 1, 1, 0, 0, 0, DateTimeKind.Utc))));

        // Saturday 2026-03-07, 20:45 UTC = Sunday 00:15 in Tehran.
        var sundayUtc = new DateTime(2026, 3, 7, 20, 45, 0, DateTimeKind.Utc);
        async Task PlaceAsync(string mobile, int quantity, DateTime createdUtc, string? then)
        {
            var shopper = NewShopper();
            await shopper.AddAsync(sold, quantity);
            var id = await OrderIdAsync((await PlaceOkAsync(shopper, mobile)).Number);
            if (then is not null) await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{id}/status", new { status = then });
            await SetCreatedAsync(id, createdUtc);
        }

        await PlaceAsync("09121110001", 1, sundayUtc.AddDays(-20), "confirmed"); // before the period: makes this customer a returning one
        await PlaceAsync("09121110001", 2, sundayUtc, "confirmed");
        await PlaceAsync("09121110002", 1, sundayUtc, "confirmed");
        await PlaceAsync("09121110003", 5, sundayUtc, null); // pending: only in the statuses

        var range = $"from={sundayUtc.AddDays(-1):O}&to={sundayUtc.AddDays(1):O}";
        var report = await GetOkAsync<ReportsBreakdownDto>(admin, $"{Url}/breakdown?{range}");

        var category = Assert.Single(report.Categories);
        Assert.Equal((3, 300_000L), (category.Count, category.Revenue));
        var province = Assert.Single(report.Provinces);
        Assert.Equal((2, 300_000L), (province.Count, province.Revenue));
        Assert.Equal([0, 2, 0, 0, 0, 0, 0], report.Weekdays); // the week starts on Saturday
        Assert.Equal(2, report.Hours[0]);
        Assert.Equal(2, report.Hours.Sum());
        Assert.Equal([("confirmed", 2), ("pending", 1)], report.Statuses.Select(s => (s.Name, s.Count)));
        Assert.Equal([("cashOnDelivery", 2)], report.PaymentMethods.Select(s => (s.Name, s.Count)));
        Assert.Equal([("shipping", 2)], report.Fulfillments.Select(s => (s.Name, s.Count)));
        Assert.Equal([("shop", 2)], report.Sources.Select(s => (s.Name, s.Count)));
        Assert.Empty(report.DiscountCodes);
        Assert.Equal(new ReportsCustomersDto(2, 1), report.Customers);

        var names = await Fixture.WithDbAsync(db => db.Products.Where(p => p.Variants.Any(v => v.Id == sold || v.Id == unsold))
            .OrderBy(p => p.Id).Select(p => p.Id).ToListAsync());
        Assert.Equal(900_000_000_000 * 900_000, report.UnsoldProducts.Single(p => p.ProductId == names[1]).Value);
        Assert.DoesNotContain(report.UnsoldProducts, p => p.ProductId == names[0]);
    }

    [Fact]
    public async Task ADayBoundaryOrder_IsBucketedByTehranMidnight_NotUtcMidnight()
    {
        var admin = await LoginAdminAsync();
        var variant = await CreateVariantAsync(admin, 100_000, 10);

        // 20:29 UTC is still the previous Tehran day (Tehran midnight is 20:30 UTC); 20:31 UTC is already the next one.
        // A different month than the other test in this file, so a shared test database never mixes the two.
        var justBefore = new DateTime(2026, 7, 1, 20, 29, 0, DateTimeKind.Utc);
        var justAfter = new DateTime(2026, 7, 1, 20, 31, 0, DateTimeKind.Utc);

        async Task<int> PlaceConfirmedAsync(DateTime createdUtc)
        {
            var shopper = NewShopper();
            await shopper.AddAsync(variant, 1);
            var placed = await PlaceOkAsync(shopper);
            var id = await OrderIdAsync(placed.Number);
            await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{id}/status", new { status = "confirmed" });
            await SetCreatedAsync(id, createdUtc);
            return id;
        }

        await PlaceConfirmedAsync(justBefore);
        await PlaceConfirmedAsync(justAfter);

        var report = await GetOkAsync<ReportsBody>(admin, $"{Url}?from={justBefore.AddDays(-1):O}&to={justAfter.AddDays(1):O}");
        Assert.Equal(2, report.Daily.Length);
        Assert.Equal(new DateTime(2026, 7, 1), report.Daily[0].Date);
        Assert.Equal(new DateTime(2026, 7, 2), report.Daily[1].Date);
        Assert.All(report.Daily, d => Assert.Equal(1, d.OrderCount));
    }

    [Fact]
    public async Task Profit_TakesOffOnlyTheCostedLinesShareOfADiscount()
    {
        var admin = await LoginAdminAsync();
        var discount = await SendOkAsync<AdminDiscountBody>(admin, HttpMethod.Post, "/api/v1/admin/discounts",
            new { code = UniqueCode("MIX"), type = "fixed", value = 40_000, minSubtotal = (long?)null, usageLimit = (int?)null, perMobileLimit = 1, expiresAtUtc = (DateTime?)null, isActive = true });
        var costed = await VariantWithCostAsync(admin, 100_000, 50_000);
        var costless = await VariantWithCostAsync(admin, 300_000, null);

        var day = new DateTime(2026, 4, 10, 4, 30, 0, DateTimeKind.Utc);
        var shopper = NewShopper();
        await shopper.AddAsync(costed, 1);
        await shopper.AddAsync(costless, 1);
        await shopper.SendAsync(HttpMethod.Post, "/api/v1/store/cart/discount", new { code = discount.Code });
        var id = await OrderIdAsync((await PlaceOkAsync(shopper)).Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{id}/status", new { status = "confirmed" });
        await SetCreatedAsync(id, day);

        var report = await GetOkAsync<ReportsBody>(admin, $"{Url}?from={day.AddDays(-1):O}&to={day.AddDays(1):O}");
        Assert.Equal(360_000, report.Summary.Revenue);
        Assert.Equal(40_000, report.Summary.GrossProfit); // 100,000 − a quarter of the discount − 50,000
        Assert.Equal(44.4m, report.Summary.MarginPercent); // 40,000 / 90,000
        Assert.Equal(40_000, report.Daily.Single().Profit);
    }

    [Fact]
    public async Task Revenue_IsNetOfTheDiscountAppliedAtCheckout_F3()
    {
        var admin = await LoginAdminAsync();
        var discount = await SendOkAsync<AdminDiscountBody>(admin, HttpMethod.Post, "/api/v1/admin/discounts",
            new { code = UniqueCode("REP"), type = "fixed", value = 30_000, minSubtotal = (long?)null, usageLimit = (int?)null, perMobileLimit = 1, expiresAtUtc = (DateTime?)null, isActive = true });
        var variant = await CreateVariantAsync(admin, 200_000, 10);

        var day = new DateTime(2026, 8, 1, 4, 30, 0, DateTimeKind.Utc);
        var shopper = NewShopper();
        await shopper.AddAsync(variant, 1);
        await shopper.SendAsync(HttpMethod.Post, "/api/v1/store/cart/discount", new { code = discount.Code });
        var placed = await PlaceOkAsync(shopper);
        var id = await OrderIdAsync(placed.Number);
        await SendOkAsync<AdminOrderBody>(admin, HttpMethod.Post, $"/api/v1/admin/orders/{id}/status", new { status = "confirmed" });
        await SetCreatedAsync(id, day);

        var report = await GetOkAsync<ReportsBody>(admin, $"{Url}?from={day.AddDays(-1):O}&to={day.AddDays(1):O}");
        Assert.Equal(170_000, report.Summary.Revenue); // 200,000 subtotal − 30,000 discount
        Assert.Equal(170_000, report.Daily.Single().Revenue);
        Assert.Equal(0, report.Summary.GrossProfit); // no known cost: no profit claimed, and no loss from the discount either
        Assert.Equal(0, report.Daily.Single().Profit);

        var breakdown = await GetOkAsync<ReportsBreakdownDto>(admin, $"{Url}/breakdown?from={day.AddDays(-1):O}&to={day.AddDays(1):O}");
        Assert.Equal(new ReportsDiscountCodeDto(discount.Code, 1, 30_000, 170_000), Assert.Single(breakdown.DiscountCodes));
    }
}
