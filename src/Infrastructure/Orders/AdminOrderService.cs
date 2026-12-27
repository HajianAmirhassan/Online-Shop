using Microsoft.EntityFrameworkCore;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Application.Orders;
using Shop.Domain.Common;
using Shop.Domain.Orders;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Orders;

internal sealed class AdminOrderService(
    ShopDbContext db, IStockService stock, ICurrentUser currentUser, TimeProvider clock)
    : IAdminOrderService
{
    private const int PageSize = 20;

    public async Task<PagedList<AdminOrderListItemDto>> ListAsync(
        AdminOrderFilter filter, int page, CancellationToken ct)
    {
        var query = db.Orders.AsNoTracking().ApplyAdminFilter(filter, TehranTime.LocalMidnightUtc(clock.GetUtcNow()));

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var digits = Digits.ToLatin(filter.Search);
            var name = PersianText.Normalize(filter.Search);
            query = int.TryParse(digits, out var number)
                ? query.Where(o => o.Number == number || o.Mobile.Contains(digits))
                : query.Where(o => o.Mobile.Contains(digits) || o.FullName.Contains(name));
        }

        page = Math.Clamp(page, 1, int.MaxValue / PageSize);
        var total = await query.CountAsync(ct);
        var ordered = filter.OldestFirst
            ? query.OrderBy(o => o.CreatedAtUtc).ThenBy(o => o.Id)
            : query.OrderByDescending(o => o.CreatedAtUtc).ThenByDescending(o => o.Id);
        var items = await ordered
            .Skip((page - 1) * PageSize).Take(PageSize)
            .Select(o => new AdminOrderListItemDto(
                o.Id, o.Number, o.Status, o.PaymentStatus, o.PaymentMethod, o.FulfillmentMethod, o.Source,
                o.FullName, o.Mobile, o.Total, o.CreatedAtUtc,
                o.TransferTracking != null))
            .ToListAsync(ct);
        return new PagedList<AdminOrderListItemDto>(items, page, PageSize, total);
    }

    public async Task<Result<AdminOrderDto>> GetAsync(int id, CancellationToken ct)
    {
        var order = await LoadAsync(id, track: false, ct);
        return order is null ? NotFound() : ToDto(order);
    }

    public Task<Result<AdminOrderDto>> ConfirmPaymentAsync(int id, CancellationToken ct) =>
        ChangeAsync(id, (order, now) => order.TryConfirmPayment(currentUser.UserId, now), restoreStock: false, ct);

    public Task<Result<AdminOrderDto>> SetStatusAsync(int id, OrderStatus status, CancellationToken ct) =>
        status is OrderStatus.Confirmed or OrderStatus.Shipped or OrderStatus.Delivered
            ? ChangeAsync(id, (order, now) => order.TryAdvance(status, currentUser.UserId, now), restoreStock: false, ct)
            : Task.FromResult<Result<AdminOrderDto>>(Error.Conflict("status_not_allowed", "api.error.order-status-change-not-allowed"));

    public Task<Result<AdminOrderDto>> SetShipmentDetailsAsync(int id, SetShipmentDetailsRequest request, CancellationToken ct)
    {
        var carrier = PersianText.NormalizeLetters(request.Carrier);
        var trackingNumber = Digits.ToLatin(PersianText.NormalizeLetters(request.TrackingNumber));
        return ChangeAsync(id, (order, now) => order.TrySetShipmentDetails(carrier, trackingNumber, now), restoreStock: false, ct);
    }

    public Task<Result<AdminOrderDto>> CancelAsync(int id, CancellationToken ct) =>
        ChangeAsync(id, (order, now) => order.TryCancel(currentUser.UserId, now), restoreStock: true, ct);

    /// <summary>
    /// Applies one guarded transition. The row version makes two simultaneous changes (e.g. two cancels) fail, so the
    /// stock is restored exactly once, in the same transaction as the status change.
    /// </summary>
    private async Task<Result<AdminOrderDto>> ChangeAsync(
        int id, Func<Order, DateTime, bool> transition, bool restoreStock, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var order = await LoadAsync(id, track: true, ct);
        if (order is null)
        {
            return NotFound();
        }

        if (!transition(order, clock.GetUtcNow().UtcDateTime))
        {
            return Error.Conflict("transition_not_allowed", Msg.Of("api.error.order-status-change-from", ("status", order.Status)));
        }

        try
        {
            await db.SaveChangesAsync(ct);
            if (restoreStock)
            {
                foreach (var item in order.Items.OrderBy(i => i.VariantId))
                {
                    await stock.IncrementAsync(item.VariantId, item.Quantity, ct);
                }
            }

            await tx.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Error.Conflict("concurrent_update", "api.error.order-concurrent-update");
        }

        return ToDto(order);
    }

    private Task<Order?> LoadAsync(int id, bool track, CancellationToken ct)
    {
        var query = db.Orders.Include(o => o.Items).Include(o => o.StatusLog).AsSplitQuery();
        if (!track)
        {
            query = query.AsNoTracking();
        }

        return query.FirstOrDefaultAsync(o => o.Id == id, ct);
    }

    private AdminOrderDto ToDto(Order order) => new(
        order.Id,
        OrderMapper.ToDto(order),
        order.ClientIp,
        order.Source,
        order.StatusLog.OrderBy(l => l.AtUtc).ThenBy(l => l.Id)
            .Select(l => new OrderStatusLogDto(l.FromStatus, l.ToStatus, l.AdminUserId, l.AtUtc)).ToList());

    private static Error NotFound() => Error.NotFound("order_not_found", "api.error.order-not-found");
}

internal static class AdminOrderQueries
{
    public static IQueryable<Order> ApplyAdminFilter(this IQueryable<Order> orders, AdminOrderFilter filter, DateTime todayStartUtc)
    {
        if (filter.NewOnly)
            orders = orders.Where(o => o.Status == OrderStatus.Pending || o.Status == OrderStatus.AwaitingPayment);
        else if (filter.Status is { } status)
            orders = orders.Where(o => o.Status == status);

        if (filter.PaymentStatus is { } paymentStatus)
            orders = orders.Where(o => o.PaymentStatus == paymentStatus);
        if (filter.WithTransferReference)
            orders = orders.Where(o => o.TransferTracking != null);
        if (filter.WithoutTransferReference)
            orders = orders.Where(o => o.TransferTracking == null);
        if (filter.Fulfillment is { } fulfillment)
            orders = orders.Where(o => o.FulfillmentMethod == fulfillment);
        if (filter.TodayOnly)
        {
            var tomorrowUtc = todayStartUtc.AddDays(1);
            orders = orders.Where(o => o.CreatedAtUtc >= todayStartUtc && o.CreatedAtUtc < tomorrowUtc);
        }

        return orders;
    }
}
