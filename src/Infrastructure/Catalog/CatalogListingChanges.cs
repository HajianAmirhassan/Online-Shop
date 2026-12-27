using Microsoft.EntityFrameworkCore;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Catalog;

internal static class CatalogListingChanges
{
    // Keep a removal visible to the sitemap after the old row disappears from the listing query.
    public static async Task TouchCategoriesAsync(ShopDbContext db, IReadOnlyCollection<int> ids, DateTime utcNow, CancellationToken ct)
    {
        if (ids.Count == 0) return;

        var categories = await db.Categories.Where(category => ids.Contains(category.Id)).ToListAsync(ct);
        foreach (var category in categories)
        {
            if (category.UpdatedAtUtc is null || category.UpdatedAtUtc < utcNow)
            {
                category.Touch(utcNow);
            }
        }
    }
}
