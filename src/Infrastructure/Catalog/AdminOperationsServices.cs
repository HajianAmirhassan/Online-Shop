using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using Shop.Application.Admin;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Domain.Catalog;
using Shop.Domain.Customers;
using Shop.Domain.Inventory;
using Shop.Domain.Orders;
using Shop.Domain.Reviews;
using Shop.Domain.Security;
using Shop.Infrastructure.Orders;
using Shop.Infrastructure.Persistence;
using Shop.Domain.Common;

namespace Shop.Infrastructure.Catalog;

internal sealed class StockAdminService(ShopDbContext db, ICurrentUser currentUser, TimeProvider clock) : IStockAdminService
{
    private const int MaxDelta = 1_000_000;

    public async Task<Result<StockAdjustResultDto>> AdjustAsync(int variantId, StockAdjustRequest request, CancellationToken ct)
    {
        if (request.Delta == 0 || Math.Abs((long)request.Delta) > MaxDelta)
        {
            return Error.Validation(new Dictionary<string, string[]> { ["delta"] = [Msg.Of("api.validation.stock-delta", ("max", MaxDelta))] });
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var now = clock.GetUtcNow().UtcDateTime;

        // One statement does the arithmetic and the bounds check, so concurrent checkouts / adjustments serialise on the
        // row lock and nothing is lost or driven below zero; OUTPUT returns the resulting stock and row version.
        var connection = db.Database.GetDbConnection();
        await using var command = connection.CreateCommand();
        command.Transaction = tx.GetDbTransaction();
        command.CommandText = """
            UPDATE ProductVariants
            SET Stock = Stock + @delta,
                AvailabilityChangedAtUtc = CASE
                    WHEN IsActive = 1 AND (Stock = 0 OR Stock + @delta = 0) THEN @now
                    ELSE AvailabilityChangedAtUtc
                END
            OUTPUT inserted.Stock, inserted.RowVersion
            WHERE Id = @id AND Stock + @delta >= 0 AND Stock + @delta <= @max
            """;
        AddParameter(command, "@delta", request.Delta);
        AddParameter(command, "@id", variantId);
        AddParameter(command, "@max", ProductVariant.MaxStock);
        AddParameter(command, "@now", now);

        int stockAfter;
        byte[] rowVersion;
        await using (var reader = await command.ExecuteReaderAsync(ct))
        {
            if (!await reader.ReadAsync(ct))
            {
                await reader.CloseAsync();
                return await db.ProductVariants.AnyAsync(v => v.Id == variantId, ct)
                    ? Error.Conflict("stock_out_of_range", "api.validation.stock-range")
                    : Error.NotFound("variant_not_found", "api.error.variant-not-found");
            }

            stockAfter = reader.GetInt32(0);
            rowVersion = (byte[])reader.GetValue(1);
        }

        db.StockAdjustments.Add(StockAdjustment.Create(
            variantId, currentUser.UserId, request.Delta, stockAfter, request.Reason, StockAdjustment.AdjustSource, now));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new StockAdjustResultDto(variantId, stockAfter, rowVersion);
    }

    public async Task<Result<IReadOnlyList<StockAdjustmentDto>>> HistoryAsync(int variantId, CancellationToken ct)
    {
        if (!await db.ProductVariants.AnyAsync(v => v.Id == variantId, ct))
        {
            return Error.NotFound("variant_not_found", "api.error.variant-not-found");
        }

        var rows = await (
                from a in db.StockAdjustments.AsNoTracking()
                where a.VariantId == variantId
                join u in db.Users.AsNoTracking() on a.AdminUserId equals u.Id into users
                from u in users.DefaultIfEmpty()
                orderby a.AtUtc descending, a.Id descending
                select new StockAdjustmentDto(a.Id, a.AtUtc, a.AdminUserId, u.UserName, a.Delta, a.StockAfter, a.Reason, a.Source))
            .Take(30)
            .ToListAsync(ct);
        return rows;
    }

    private static void AddParameter(System.Data.Common.DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }
}

internal sealed class DashboardService(ShopDbContext db, TimeProvider clock, ICurrentUser currentUser, IReportsService reports) : IDashboardService
{
    public async Task<DashboardDto> GetAsync(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var todayStartUtc = TehranTime.LocalMidnightUtc(now);

        DashboardOrdersDto? orders = null;
        if (currentUser.HasPermission(Permissions.OrdersView))
        {
            var newOrders = await db.Orders.ApplyAdminFilter(new(NewOnly: true), todayStartUtc).CountAsync(ct);
            var waiting = await db.Orders.ApplyAdminFilter(new(OrderStatus.AwaitingPayment, WithTransferReference: true), todayStartUtc).CountAsync(ct);
            var toShip = await db.Orders.ApplyAdminFilter(new(OrderStatus.Confirmed, Fulfillment: FulfillmentMethod.Shipping), todayStartUtc).CountAsync(ct);
            var forPickup = await db.Orders.ApplyAdminFilter(new(OrderStatus.Confirmed, Fulfillment: FulfillmentMethod.Pickup), todayStartUtc).CountAsync(ct);
            var today = await db.Orders.ApplyAdminFilter(new(TodayOnly: true), todayStartUtc).CountAsync(ct);
            orders = new DashboardOrdersDto(newOrders, waiting, toShip, today, forPickup);
        }

        DashboardReportsDto? reportsCard = null;
        if (currentUser.HasPermission(Permissions.ReportsView))
        {
            var localDay = now.ToOffset(TehranTime.Offset).Date;
            var calendar = new PersianCalendar();
            var monthStart = calendar.ToDateTime(calendar.GetYear(localDay), calendar.GetMonth(localDay), 1, 0, 0, 0, 0);
            var monthStartUtc = new DateTimeOffset(monthStart, TehranTime.Offset).UtcDateTime;
            var tomorrowUtc = todayStartUtc.AddDays(1);
            var trendStartUtc = todayStartUtc.AddDays(-29);
            var todayReport = await reports.GetAsync(todayStartUtc, tomorrowUtc, ct);
            var monthReport = await reports.GetAsync(monthStartUtc, tomorrowUtc, ct);
            var trend = trendStartUtc < monthStartUtc ? await reports.GetAsync(trendStartUtc, tomorrowUtc, ct) : monthReport;
            var byDate = trend.Daily.ToDictionary(d => d.Date, d => d.Revenue);
            var sparkline = Enumerable.Range(0, 30)
                .Select(i => TehranTime.LocalDate(trendStartUtc.AddDays(i)))
                .Select(date => byDate.GetValueOrDefault(date))
                .ToList();
            reportsCard = new DashboardReportsDto(
                todayReport.Summary.Revenue, todayReport.Summary.GrossProfit,
                monthReport.Summary.Revenue, monthReport.Summary.GrossProfit,
                monthReport.Summary.OrdersWithoutCost, monthReport.Summary.ItemsWithoutCost, sparkline, todayStartUtc, monthStartUtc);
        }

        int? pendingReviews = currentUser.HasPermission(Permissions.ReviewsView)
            ? await db.ProductReviews.CountAsync(r => r.Status == ReviewStatus.Pending, ct)
            : null;

        DashboardLowStockDto? lowStock = null;
        if (currentUser.HasPermission(Permissions.CatalogView))
        {
            var low = await db.LowStockVariants().CountAsync(ct);
            lowStock = new DashboardLowStockDto(low, LowStockQueries.Threshold);
        }

        int? draftProducts = currentUser.HasPermission(Permissions.CatalogView)
            ? await db.Products.CountAsync(p => p.Status == ProductStatus.Draft, ct)
            : null;

        int? newConsultations = currentUser.HasPermission(Permissions.OrdersView)
            ? await db.ConsultationRequests.CountAsync(r => r.Status == ConsultationStatus.New, ct)
            : null;

        return new DashboardDto(orders, reportsCard, pendingReviews, lowStock, draftProducts, newConsultations);
    }
}

internal static class LowStockQueries
{
    public const int Threshold = 3;

    public static IQueryable<AdminLowStockVariantDto> LowStockVariants(this ShopDbContext db) =>
        from variant in db.ProductVariants.AsNoTracking()
        join product in db.Products.AsNoTracking() on variant.ProductId equals product.Id
        where variant.IsActive && variant.Stock <= (variant.LowStockThreshold ?? Threshold) && product.Status == ProductStatus.Published
        select new AdminLowStockVariantDto
        {
            ProductId = product.Id, ProductName = product.Name, VariantId = variant.Id, Sku = variant.Sku, Stock = variant.Stock, Threshold = variant.LowStockThreshold ?? Threshold,
        };
}
