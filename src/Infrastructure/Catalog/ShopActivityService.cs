using Microsoft.EntityFrameworkCore;
using Shop.Application.Admin;
using Shop.Domain.Catalog;
using Shop.Domain.Common;
using Shop.Domain.Orders;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Catalog;

internal sealed class ShopActivityService(ShopDbContext db, TimeProvider clock) : IShopActivityService
{
    public async Task RecordAsync(ShopActivityRequest request, CancellationToken ct)
    {
        string? term = null;
        if (request.Kind == "emptySearch")
        {
            term = PersianText.Normalize(request.SearchTerm);
            // Only short catalog-like terms. Reject email addresses, phone-like numbers and other punctuation.
            if (term.Length is < 2 or > 60 || term.Count(char.IsDigit) >= 7 ||
                term.Any(c => !char.IsLetterOrDigit(c) && c is not (' ' or '-' or '\u200c')))
                return;
        }
        else if (request.Kind is not ("productView" or "addToCart" or "checkoutStart"))
        {
            return;
        }

        db.ShopActivities.Add(new ShopActivity { Kind = request.Kind, SearchTerm = term, AtUtc = clock.GetUtcNow().UtcDateTime });
        await db.SaveChangesAsync(ct);
    }

    public async Task<ShopActivityReport> ReportAsync(DateTime fromUtc, DateTime toUtc, CancellationToken ct)
    {
        var activity = db.ShopActivities.AsNoTracking().Where(a => a.AtUtc >= fromUtc && a.AtUtc < toUtc);
        var counts = await activity.GroupBy(a => a.Kind).Select(g => new { Kind = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Kind, x => x.Count, ct);
        var searches = await activity.Where(a => a.Kind == "emptySearch" && a.SearchTerm != null)
            .GroupBy(a => a.SearchTerm!).Select(g => new { Term = g.Key, Count = g.Count() })
            .OrderByDescending(g => g.Count).ThenBy(g => g.Term).Take(20)
            .Select(g => new SearchTermCount(g.Term, g.Count)).ToListAsync(ct);
        var orders = await db.Orders.CountAsync(o => o.Source == OrderSource.Shop && o.CreatedAtUtc >= fromUtc && o.CreatedAtUtc < toUtc, ct);
        return new ShopActivityReport(counts.GetValueOrDefault("productView"), counts.GetValueOrDefault("addToCart"),
            counts.GetValueOrDefault("checkoutStart"), orders, searches);
    }
}
