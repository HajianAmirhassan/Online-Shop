using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Shop.Application.Admin;
using Shop.Domain.Catalog;
using Shop.Domain.Common;
using Shop.Domain.Orders;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Orders;

/// <summary>Sales/profit reports (docs/19 F2). Counted orders: Confirmed, Shipped, Delivered.</summary>
internal sealed class ReportsService(ShopDbContext db) : IReportsService
{
    private static readonly OrderStatus[] CountedStatuses = [OrderStatus.Confirmed, OrderStatus.Shipped, OrderStatus.Delivered];

    public async Task<ReportsDto> GetAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct)
    {
        var orders = await db.Orders.AsNoTracking()
            .Where(o => CountedStatuses.Contains(o.Status) && o.CreatedAtUtc >= fromUtc && o.CreatedAtUtc < toUtc)
            .Select(o => new { o.Id, o.CreatedAtUtc, o.Subtotal, o.DiscountAmount, o.ShippingFee, o.Total })
            .ToListAsync(ct);
        var orderIds = orders.Select(o => o.Id).ToList();

        var items = orderIds.Count == 0
            ? []
            : await (
                from i in db.OrderItems.AsNoTracking()
                where orderIds.Contains(i.OrderId)
                join v in db.ProductVariants.AsNoTracking() on i.VariantId equals v.Id
                join p in db.Products.AsNoTracking() on v.ProductId equals p.Id
                select new { i.OrderId, i.Quantity, i.UnitPrice, i.UnitCost, ProductId = p.Id, p.Name, p.Slug })
                .ToListAsync(ct);

        // Profit only covers lines with a known cost, so only their share of the order's discount comes off it.
        var costedByOrder = items.Where(i => i.UnitCost is not null).GroupBy(i => i.OrderId)
            .ToDictionary(g => g.Key, g => (Revenue: g.Sum(i => i.UnitPrice * i.Quantity), Cost: g.Sum(i => i.UnitCost!.Value * i.Quantity)));
        var costed = orders.Where(o => costedByOrder.ContainsKey(o.Id)).ToDictionary(o => o.Id, o =>
        {
            var (gross, cost) = costedByOrder[o.Id];
            var net = gross - (long)Math.Round((decimal)o.DiscountAmount * gross / o.Subtotal);
            return (Revenue: net, Profit: net - cost);
        });

        var revenue = orders.Sum(o => o.Subtotal - o.DiscountAmount);
        var shippingCollected = orders.Sum(o => o.ShippingFee);
        var costOfGoods = costedByOrder.Values.Sum(c => c.Cost);
        var grossProfit = costed.Values.Sum(c => c.Profit);
        var costedRevenue = costed.Values.Sum(c => c.Revenue);
        var marginPercent = costedRevenue > 0 ? Math.Round(grossProfit * 100m / costedRevenue, 1) : 0m;
        var orderCount = orders.Count;
        var averageOrderValue = orderCount > 0 ? orders.Sum(o => o.Total) / orderCount : 0;
        var itemsWithoutCost = items.Count(i => i.UnitCost is null);
        var ordersWithoutCost = items.Where(i => i.UnitCost is null).Select(i => i.OrderId).Distinct().Count();

        var summary = new ReportsSummaryDto(revenue, shippingCollected, costOfGoods, grossProfit, marginPercent, orderCount, averageOrderValue, ordersWithoutCost, itemsWithoutCost);

        var daily = orders.GroupBy(o => TehranTime.LocalDate(o.CreatedAtUtc))
            .Select(g => new ReportsDailyPointDto(
                g.Key,
                g.Sum(o => o.Subtotal - o.DiscountAmount),
                g.Sum(o => costed.GetValueOrDefault(o.Id).Profit),
                g.Count()))
            .OrderBy(d => d.Date)
            .ToList();

        var byProduct = items.GroupBy(i => new { i.ProductId, i.Name, i.Slug })
            .Select(g => new ReportsProductDto(
                g.Key.ProductId, g.Key.Name, g.Key.Slug,
                g.Sum(i => i.UnitPrice * i.Quantity),
                g.Where(i => i.UnitCost is not null).Sum(i => i.UnitPrice * i.Quantity - i.UnitCost!.Value * i.Quantity)))
            .ToList();

        var topByRevenue = byProduct.OrderByDescending(p => p.Revenue).Take(10).ToList();
        var topByProfit = byProduct.OrderByDescending(p => p.Profit).Take(10).ToList();

        return new ReportsDto(fromUtc, toUtc, summary, daily, topByRevenue, topByProfit);
    }

    public async Task<ReportsBreakdownDto> GetBreakdownAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct)
    {
        var placed = await db.Orders.AsNoTracking()
            .Where(o => o.CreatedAtUtc >= fromUtc && o.CreatedAtUtc < toUtc)
            .Select(o => new
            {
                o.Status, o.CreatedAtUtc, Revenue = o.Subtotal - o.DiscountAmount, o.DiscountAmount, o.DiscountCode,
                o.PaymentMethod, o.FulfillmentMethod, o.Source, o.Province, o.Mobile,
            })
            .ToListAsync(ct);
        var counted = placed.Where(o => CountedStatuses.Contains(o.Status)).ToList();

        var weekdays = new int[7];
        var hours = new int[24];
        foreach (var order in counted)
        {
            var local = order.CreatedAtUtc + TehranTime.Offset;
            weekdays[((int)local.DayOfWeek + 1) % 7]++;
            hours[local.Hour]++;
        }

        var sold = CountedOrders().Where(o => o.CreatedAtUtc >= fromUtc && o.CreatedAtUtc < toUtc).SelectMany(o => o.Items)
            .Join(db.ProductVariants, i => i.VariantId, v => v.Id, (i, v) => new { v.ProductId, i.Quantity, i.UnitPrice });
        var categories = await (
                from i in sold
                join p in db.Products on i.ProductId equals p.Id
                join c in db.Categories on p.CategoryId equals c.Id
                group i by new { c.Id, c.Name } into g
                orderby g.Sum(i => i.UnitPrice * i.Quantity) descending, g.Key.Id
                select new ReportsGroupDto(g.Key.Name, g.Sum(i => i.Quantity), g.Sum(i => i.UnitPrice * i.Quantity)))
            .ToListAsync(ct);

        var returning = await CountedOrders().Where(o => o.CreatedAtUtc >= fromUtc && o.CreatedAtUtc < toUtc)
            .Select(o => o.Mobile).Distinct()
            .CountAsync(mobile => CountedOrders().Any(o => o.Mobile == mobile && o.CreatedAtUtc < fromUtc), ct);

        var unsold = await db.Products.AsNoTracking()
            .Where(p => p.Status == ProductStatus.Published && p.CreatedAtUtc < fromUtc
                && p.Variants.Any(v => v.IsActive && v.Stock > 0) && !sold.Any(i => i.ProductId == p.Id))
            .Select(p => new
            {
                p.Id, p.Name,
                Stock = p.Variants.Where(v => v.IsActive).Sum(v => v.Stock),
                Value = p.Variants.Where(v => v.IsActive).Sum(v => v.Stock * v.Price),
            })
            .OrderByDescending(p => p.Value).ThenBy(p => p.Id)
            .Take(10)
            .Select(p => new ReportsUnsoldProductDto(p.Id, p.Name, p.Stock, p.Value))
            .ToListAsync(ct);

        return new ReportsBreakdownDto(
            categories,
            Group(counted.Where(o => o.Province.Length > 0), o => o.Province.Trim(), o => o.Revenue).OrderByDescending(g => g.Revenue).ToList(),
            weekdays, hours,
            Group(placed, o => Name(o.Status), o => o.Revenue),
            Group(counted, o => Name(o.PaymentMethod), o => o.Revenue),
            Group(counted, o => Name(o.FulfillmentMethod), o => o.Revenue),
            Group(counted, o => Name(o.Source), o => o.Revenue),
            counted.Where(o => o.DiscountCode is not null).GroupBy(o => o.DiscountCode!)
                .Select(g => new ReportsDiscountCodeDto(g.Key, g.Count(), g.Sum(o => o.DiscountAmount), g.Sum(o => o.Revenue)))
                .OrderByDescending(d => d.OrderCount).ThenBy(d => d.Code, StringComparer.Ordinal).Take(10).ToList(),
            new ReportsCustomersDto(counted.Select(o => o.Mobile).Distinct().Count(), returning),
            unsold);
    }

    private IQueryable<Order> CountedOrders() => db.Orders.AsNoTracking().Where(o => CountedStatuses.Contains(o.Status));

    private static List<ReportsGroupDto> Group<T>(IEnumerable<T> orders, Func<T, string> name, Func<T, long> revenue) =>
        orders.GroupBy(name).Select(g => new ReportsGroupDto(g.Key, g.Count(), g.Sum(revenue))).OrderByDescending(g => g.Count).ToList();

    /// <summary>The same spelling the API uses for enums everywhere else.</summary>
    private static string Name(Enum value) => JsonNamingPolicy.CamelCase.ConvertName(value.ToString());
}
