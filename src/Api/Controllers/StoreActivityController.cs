using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shop.Api.Infrastructure;
using Shop.Application.Admin;

namespace Shop.Api.Controllers;

[Route("api/v1/store/activity")]
[Tags("Store")]
[AllowAnonymous]
[StorefrontApi]
[StorefrontEndpoint]
public sealed class StoreActivityController(IShopActivityService activity) : ApiControllerBase
{
    [HttpPost]
    [EnableRateLimiting(StoreEndpointsPolicies.Activity)]
    public async Task<IActionResult> Record([FromBody] ShopActivityRequest request, CancellationToken ct)
    {
        await activity.RecordAsync(request, ct);
        return Http(Results.Ok(true));
    }
}
