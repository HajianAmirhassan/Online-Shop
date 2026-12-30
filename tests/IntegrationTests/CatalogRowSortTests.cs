using Microsoft.EntityFrameworkCore;

namespace Shop.IntegrationTests;

/// <summary>The orderings behind the home page's best-seller and discount rows.</summary>
[Collection(ApiCollection.Name)]
public sealed class CatalogRowSortTests(ApiFixture fixture) : StoreTestBase(fixture)
{
    private async Task<string[]> SlugsAsync(string category, string sort) =>
        (await GetOkAsync<ProductListBody>(NewClient(), $"/api/v1/catalog/products?category={category}&sort={sort}")).Items.Select(i => i.Slug).ToArray();

    [Fact]
    public async Task BestSelling_CountsUnitsWithoutCancelledOrders_ThenViews()
    {
        var admin = await LoginAdminAsync();
        var slug = Unique("cat");
        var category = await CreateCategoryAsync(admin, slug);
        var sold = await CreateProductAsync(admin, category.Id, Unique("sold"), variants: [(100_000, 9)]);
        var seen = await CreateProductAsync(admin, category.Id, Unique("seen"), variants: [(100_000, 9)]);
        var cancelled = await CreateProductAsync(admin, category.Id, Unique("cancelled"), variants: [(100_000, 9)]);
        // Orders for two variants (1 + 2 units): only their total puts this product ahead of the one that sold 2.
        var twoVariants = await CreateProductAsync(admin, category.Id, Unique("two"), variants: [(100_000, 9), (110_000, 9)]);
        await OrderAsync(twoVariants.Variants[0].Id, 1);
        await OrderAsync(twoVariants.Variants[1].Id, 2);
        await OrderAsync(sold.Variants[0].Id, 2);
        var cancelledNumber = await OrderAsync(cancelled.Variants[0].Id, 5);
        await Fixture.WithDbAsync(async db =>
        {
            await db.Products.Where(p => p.Id == seen.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.ViewCount, 7L));
            return await db.Orders.Where(o => o.Number == cancelledNumber).ExecuteUpdateAsync(s => s.SetProperty(o => o.Status, Shop.Domain.Orders.OrderStatus.Cancelled));
        });

        Assert.Equal([twoVariants.Slug, sold.Slug, seen.Slug, cancelled.Slug], await SlugsAsync(slug, "best-selling"));
    }

    [Fact]
    public async Task Discount_PutsTheLargestPercentageFirst()
    {
        var admin = await LoginAdminAsync();
        var slug = Unique("cat");
        var category = await CreateCategoryAsync(admin, slug);
        var big = await CreateProductAsync(admin, category.Id, Unique("big"), variants: [(50_000, 3)]);
        var small = await CreateProductAsync(admin, category.Id, Unique("small"), variants: [(900_000, 3)]);
        var none = await CreateProductAsync(admin, category.Id, Unique("none"), variants: [(10_000, 3)]);
        await Fixture.WithDbAsync(async db =>
        {
            await db.ProductVariants.Where(v => v.ProductId == big.Id).ExecuteUpdateAsync(s => s.SetProperty(v => v.CompareAtPrice, 100_000L));
            return await db.ProductVariants.Where(v => v.ProductId == small.Id).ExecuteUpdateAsync(s => s.SetProperty(v => v.CompareAtPrice, 1_000_000L));
        });

        Assert.Equal([big.Slug, small.Slug, none.Slug], await SlugsAsync(slug, "discount"));
    }

    private async Task<int> OrderAsync(int variantId, int quantity)
    {
        var shopper = NewShopper();
        (await shopper.AddAsync(variantId, quantity)).EnsureSuccessStatusCode();
        return (await PlaceOkAsync(shopper)).Number;
    }
}
