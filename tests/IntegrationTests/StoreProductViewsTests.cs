using System.Net;

namespace Shop.IntegrationTests;

public sealed class StoreProductViewsTests(ApiFixture fixture) : StoreTestBase(fixture)
{
    [Fact]
    public async Task ProductView_IncrementsAndIsReturnedOnThePublicDetail()
    {
        var admin = await LoginAdminAsync();
        var categoryId = (await CreateCategoryAsync(admin, Unique("cat"))).Id;
        var product = await CreateProductAsync(admin, categoryId, Unique("p"));
        var shopper = NewShopper();

        var first = await shopper.SendAsync(HttpMethod.Post, $"/api/v1/store/products/{product.Slug}/view");
        var second = await shopper.SendAsync(HttpMethod.Post, $"/api/v1/store/products/{product.Slug}/view");
        var detail = await GetOkAsync<ProductDetailBody>(NewClient(), $"/api/v1/catalog/products/{product.Slug}");
        var adminList = await GetOkAsync<AdminProductListBody>(admin, $"/api/v1/admin/products?q={product.Slug}");

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(1, (await Shopper.ReadAsync<ProductViewCountBody>(first)).ViewCount);
        Assert.Equal(2, (await Shopper.ReadAsync<ProductViewCountBody>(second)).ViewCount);
        Assert.Equal(2, detail.ViewCount);
        Assert.Equal(2, Assert.Single(adminList.Items).ViewCount);
    }

    [Fact]
    public async Task ProductView_ConcurrentRequestsAreNotLost()
    {
        var admin = await LoginAdminAsync();
        var categoryId = (await CreateCategoryAsync(admin, Unique("cat"))).Id;
        var product = await CreateProductAsync(admin, categoryId, Unique("p"));
        var shopper = NewShopper();

        var responses = await Task.WhenAll(Enumerable.Range(0, 16)
            .Select(_ => shopper.SendAsync(HttpMethod.Post, $"/api/v1/store/products/{product.Slug}/view")));
        var detail = await GetOkAsync<ProductDetailBody>(NewClient(), $"/api/v1/catalog/products/{product.Slug}");

        Assert.All(responses, response => Assert.Equal(HttpStatusCode.OK, response.StatusCode));
        Assert.Equal(16, detail.ViewCount);
    }

    [Fact]
    public async Task ProductView_RequiresTheStorefrontServerKey_AndDoesNotCountDrafts()
    {
        var admin = await LoginAdminAsync();
        var categoryId = (await CreateCategoryAsync(admin, Unique("cat"))).Id;
        var draft = await CreateProductAsync(admin, categoryId, Unique("draft"), status: "draft");
        var client = NewClient();

        await AssertProblemAsync(await client.PostAsync($"/api/v1/store/products/{draft.Slug}/view", null), 401, "storefront_key_invalid");
        var shopper = NewShopper();
        await AssertProblemAsync(await shopper.SendAsync(HttpMethod.Post, $"/api/v1/store/products/{draft.Slug}/view"), 404, "product_not_found");
    }
}
