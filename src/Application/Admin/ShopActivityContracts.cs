namespace Shop.Application.Admin;

public sealed record ShopActivityRequest(string Kind, string? SearchTerm = null);
public sealed record SearchTermCount(string Term, int Count);
public sealed record ShopActivityReport(int ProductViews, int AddToCart, int CheckoutStarts, int OrdersPlaced,
    IReadOnlyList<SearchTermCount> EmptySearches);

public interface IShopActivityService
{
    Task RecordAsync(ShopActivityRequest request, CancellationToken ct);
    Task<ShopActivityReport> ReportAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct);
}
