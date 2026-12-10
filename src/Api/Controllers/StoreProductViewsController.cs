using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shop.Api.Infrastructure;
using Shop.Application.Catalog;

namespace Shop.Api.Controllers;

[Route("api/v1/store/products")]
[Tags("Store")]
[AllowAnonymous]
[StorefrontApi]
[StorefrontEndpoint]
public sealed class StoreProductViewsController(ICatalogService catalog) : ApiControllerBase
{
    [HttpPost("{slug}/view")]
    [EnableRateLimiting(StoreEndpointsPolicies.ProductView)]
    public async Task<IActionResult> Record(string slug, CancellationToken ct) =>
        Http(await catalog.RecordProductViewAsync(slug, ct), Results.Ok);
}
