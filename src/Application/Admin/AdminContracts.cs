using FluentValidation;
using Shop.Application.Common;

namespace Shop.Application.Admin;

public sealed record DashboardOrdersDto(int NewOrders, int TransferReferenceWaiting, int ConfirmedToShip, int OrdersToday, int ConfirmedForPickup);

/// <summary>The month's counts of what the profit leaves out (no cost price); today is part of the month.</summary>
public sealed record DashboardReportsDto(
    long TodayRevenue, long TodayProfit, long MonthRevenue, long MonthProfit, int MonthOrdersWithoutCost, int MonthItemsWithoutCost,
    IReadOnlyList<long> Sparkline30d, DateTime TodayStartUtc, DateTime MonthStartUtc);

public sealed record DashboardLowStockDto(int Count, int Threshold);

/// <summary>
/// The dashboard's cards, each present only when the caller holds its permission (docs/19 F2): a card the account
/// can't see is simply missing from the response, not zeroed or guessed. Every present card links to a filtered
/// admin page.
/// </summary>
public sealed record DashboardDto(
    DashboardOrdersDto? Orders, DashboardReportsDto? Reports, int? PendingReviews, DashboardLowStockDto? LowStock, int? DraftProducts,
    int? NewConsultations = null);

public interface IDashboardService
{
    Task<DashboardDto> GetAsync(CancellationToken ct);
}

public sealed record StockAdjustRequest(int Delta, string? Reason);

public sealed record StockAdjustResultDto(int VariantId, int Stock, byte[] RowVersion);

public sealed record StockAdjustmentDto(
    int Id, DateTime AtUtc, Guid? AdminUserId, string? AdminUsername, int Delta, int StockAfter, string? Reason, string Source);

public interface IStockAdminService
{
    /// <summary>One atomic UPDATE (Stock = Stock + delta, never below 0): concurrent checkouts and adjustments can't lose updates.</summary>
    Task<Result<StockAdjustResultDto>> AdjustAsync(int variantId, StockAdjustRequest request, CancellationToken ct);

    Task<Result<IReadOnlyList<StockAdjustmentDto>>> HistoryAsync(int variantId, CancellationToken ct);
}

// ---- reports (docs/19 F2) ----

/// <summary>
/// One period's numbers. Counted orders: Confirmed, Shipped, Delivered (Cancelled and still-pending orders never
/// count). <see cref="Revenue"/> is the sum of item totals of those orders minus their
/// discounts. <see cref="CostOfGoods"/>/<see cref="GrossProfit"/> only use order lines
/// whose variant had a cost price at the time of the order; a line with none is skipped, never treated as zero or as pure
/// profit, and only the counted lines' share of an order's discount comes off the profit. The margin is that profit over the same
/// lines' revenue.
/// <see cref="ItemsWithoutCost"/>/<see cref="OrdersWithoutCost"/> say how many lines/orders that affects.
/// </summary>
public sealed record ReportsSummaryDto(
    long Revenue, long ShippingCollected, long CostOfGoods, long GrossProfit, decimal MarginPercent,
    int OrderCount, long AverageOrderValue, int OrdersWithoutCost, int ItemsWithoutCost);

/// <summary>One calendar day (Tehran time). <see cref="Profit"/> only sums lines with a known cost, same rule as the summary.</summary>
public sealed record ReportsDailyPointDto(DateTime Date, long Revenue, long Profit, int OrderCount);

/// <summary>One product's totals over the whole period, for the top-10 tables.</summary>
public sealed record ReportsProductDto(int ProductId, string ProductName, string Slug, long Revenue, long Profit);

public sealed record ReportsDto(
    DateTime FromUtc, DateTime ToUtc, ReportsSummaryDto Summary, IReadOnlyList<ReportsDailyPointDto> Daily,
    IReadOnlyList<ReportsProductDto> TopByRevenue, IReadOnlyList<ReportsProductDto> TopByProfit);

/// <summary>One bar of a breakdown. <see cref="Count"/> is units for categories and orders everywhere else.</summary>
public sealed record ReportsGroupDto(string Name, int Count, long Revenue);

public sealed record ReportsDiscountCodeDto(string Code, int OrderCount, long Discount, long Revenue);

/// <summary>Distinct mobiles with a counted order in the period; returning ones already had a counted order before it.</summary>
public sealed record ReportsCustomersDto(int Total, int Returning);

/// <summary>A published product in stock now, created before the period, without a counted sale in it. Value is stock × price.</summary>
public sealed record ReportsUnsoldProductDto(int ProductId, string ProductName, int Stock, long Value);

/// <summary>
/// Where, when and how the period's counted orders were placed. <see cref="Statuses"/> alone covers every order placed in the
/// period, so cancellations show. Weekdays start on Saturday; weekdays and hours are Tehran time. Pickup orders have no
/// province and are left out of <see cref="Provinces"/>. Category revenue is before order discounts, like the product tables.
/// </summary>
public sealed record ReportsBreakdownDto(
    IReadOnlyList<ReportsGroupDto> Categories, IReadOnlyList<ReportsGroupDto> Provinces,
    IReadOnlyList<int> Weekdays, IReadOnlyList<int> Hours,
    IReadOnlyList<ReportsGroupDto> Statuses, IReadOnlyList<ReportsGroupDto> PaymentMethods,
    IReadOnlyList<ReportsGroupDto> Fulfillments, IReadOnlyList<ReportsGroupDto> Sources,
    IReadOnlyList<ReportsDiscountCodeDto> DiscountCodes, ReportsCustomersDto Customers,
    IReadOnlyList<ReportsUnsoldProductDto> UnsoldProducts);

public interface IReportsService
{
    Task<ReportsBreakdownDto> GetBreakdownAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct);

    /// <summary>[fromUtc, toUtc): both already converted from the admin's chosen Tehran-local day range.</summary>
    Task<ReportsDto> GetAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct);
}

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().MaximumLength(128);
        RuleFor(x => x.NewPassword).NotEmpty().MaximumLength(128);
    }
}
