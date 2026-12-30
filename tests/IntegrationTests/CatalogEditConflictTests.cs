using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shop.Application.Catalog;

namespace Shop.IntegrationTests;

/// <summary>Admin forms that were open while a customer bought something or another admin saved (docs/06).</summary>
public sealed class CatalogEditConflictTests(ApiFixture fixture) : CatalogTestBase(fixture)
{
    private async Task<(HttpClient Admin, int CategoryId, AdminProductBody Product)> SeedAsync()
    {
        var admin = await LoginAdminAsync();
        var categoryId = (await CreateCategoryAsync(admin, Unique("cat"))).Id;
        return (admin, categoryId, await CreateProductAsync(admin, categoryId, Unique("p"), variants: (100_000L, 5)));
    }

    /// <summary>What checkout does to the stock.</summary>
    private async Task SellAsync(int variantId, int quantity)
    {
        using var scope = Fixture.Factory.Services.CreateScope();
        Assert.True(await scope.ServiceProvider.GetRequiredService<IStockService>().TryDecrementAsync(variantId, quantity, CancellationToken.None));
    }

    /// <summary>What the variant form sends: the edited values plus what it was loaded with.</summary>
    private static Task<HttpResponseMessage> SaveVariantAsync(HttpClient admin, AdminVariantBody loaded, long price, int stock) =>
        SendAsync(admin, HttpMethod.Put, $"/api/v1/admin/variants/{loaded.Id}", new
        {
            loaded.Sku, price, loaded.CompareAtPrice, stock, loaded.IsActive, loaded.SortOrder, loaded.RowVersion,
            loaded.DetailsVersion, loadedStock = loaded.Stock,
        });

    private static Task<HttpResponseMessage> SaveProductAsync(HttpClient admin, int categoryId, AdminProductBody loaded, string name) =>
        SendAsync(admin, HttpMethod.Put, $"/api/v1/admin/products/{loaded.Id}",
            new { categoryId, name, description = "توضیح", status = "published", loaded.DetailsVersion });

    private static async Task<AdminProductBody> ReadAsync(HttpClient admin, int id) =>
        await GetOkAsync<AdminProductBody>(admin, $"/api/v1/admin/products/{id}");

    [Fact]
    public async Task PriceEdit_AfterASale_IsSaved_AndKeepsTheSoldStock()
    {
        var (admin, _, product) = await SeedAsync();
        var loaded = product.Variants[0];
        await SellAsync(loaded.Id, 2);

        var response = await SaveVariantAsync(admin, loaded, 120_000, loaded.Stock);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var now = (await ReadAsync(admin, product.Id)).Variants[0];
        Assert.Equal((120_000L, 3), (now.Price, now.Stock));
        Assert.False(await Fixture.WithDbAsync(db => db.StockAdjustments.AnyAsync(a => a.VariantId == loaded.Id)), "no stock change was made by the admin");
    }

    [Fact]
    public async Task StockEdit_AfterASale_IsAConflict_AndChangesNothing()
    {
        var (admin, _, product) = await SeedAsync();
        var loaded = product.Variants[0];
        await SellAsync(loaded.Id, 2);

        await AssertProblemAsync(await SaveVariantAsync(admin, loaded, 120_000, 50), 409);

        var now = (await ReadAsync(admin, product.Id)).Variants[0];
        Assert.Equal((100_000L, 3), (now.Price, now.Stock));
    }

    [Fact]
    public async Task PriceEdit_AfterAnotherAdminsEdit_IsAConflict()
    {
        var (admin, _, product) = await SeedAsync();
        var loaded = product.Variants[0];
        Assert.Equal(HttpStatusCode.OK, (await SaveVariantAsync(admin, loaded, 110_000, loaded.Stock)).StatusCode);

        await AssertProblemAsync(await SaveVariantAsync(admin, loaded, 120_000, loaded.Stock), 409);

        Assert.Equal(110_000, (await ReadAsync(admin, product.Id)).Variants[0].Price);
    }

    [Fact]
    public async Task ProductEdit_FromAStaleForm_IsAConflict_ButOtherPanelsDoNotBlockIt()
    {
        var (admin, categoryId, loaded) = await SeedAsync();
        // Another panel of the same page: it touches the product's date, not the fields of this form.
        Assert.Equal(HttpStatusCode.OK, (await SaveVariantAsync(admin, loaded.Variants[0], 110_000, 5)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SaveProductAsync(admin, categoryId, loaded, "نام ادمین اول")).StatusCode);

        await AssertProblemAsync(await SaveProductAsync(admin, categoryId, loaded, "نام ادمین دوم"), 409);

        Assert.Equal("نام ادمین اول", (await ReadAsync(admin, loaded.Id)).Name);
    }

    [Fact]
    public async Task ProductEdits_AtTheSameMoment_SaveExactlyOne()
    {
        var (admin, categoryId, loaded) = await SeedAsync();

        var responses = await Task.WhenAll(Enumerable.Range(1, 6).Select(i => SaveProductAsync(admin, categoryId, loaded, $"نام هم‌زمان {i}")));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Equal(5, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task BulkStatus_ChangesOnlyTheStatus_AndAnOpenFormCannotUndoIt()
    {
        var (admin, categoryId, first) = await SeedAsync();
        var second = await CreateProductAsync(admin, categoryId, Unique("p"), status: "archived");
        Task<HttpResponseMessage> Archive(params int[] ids) =>
            SendAsync(admin, HttpMethod.Put, "/api/v1/admin/products/status", new { ids, status = "archived" });

        // All or nothing: one unknown id changes no product.
        await AssertProblemAsync(await Archive(first.Id, int.MaxValue), 404);
        Assert.Equal("published", (await ReadAsync(admin, first.Id)).Status);
        await AssertProblemAsync(await Archive(), 400);
        await AssertProblemAsync(await Archive(first.Id, first.Id), 400);

        var result = await SendOkAsync<ProductBatchUpdateBody>(admin, HttpMethod.Put, "/api/v1/admin/products/status",
            new { ids = new[] { first.Id, second.Id }, status = "archived" });

        Assert.Equal(1, result.UpdatedCount); // the second one was archived already
        var now = await ReadAsync(admin, first.Id);
        Assert.Equal(("archived", first.Name, first.AttributesVersion), (now.Status, now.Name, now.AttributesVersion));
        await AssertProblemAsync(await SaveProductAsync(admin, categoryId, first, "نام"), 409);

        var (customer, _, _) = await RegisterCustomerAsync();
        await AssertProblemAsync(await SendAsync(customer, HttpMethod.Put, "/api/v1/admin/products/status",
            new { ids = new[] { first.Id }, status = "published" }), 403);
    }

    [Fact]
    public async Task AttributeEdit_FromAStaleForm_IsAConflict()
    {
        var (admin, _, loaded) = await SeedAsync();
        var attributes = await AttributesAsync(admin);
        Task<HttpResponseMessage> Save(string wattage) => SendAsync(admin, HttpMethod.Put, $"/api/v1/admin/products/{loaded.Id}/attributes",
            new { values = new[] { Opt(attributes, "wattage", wattage) }, loaded.AttributesVersion });

        Assert.Equal(HttpStatusCode.OK, (await Save("9w")).StatusCode);
        await AssertProblemAsync(await Save("12w"), 409);
    }
}
