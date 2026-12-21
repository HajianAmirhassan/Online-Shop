using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shop.Api.Infrastructure;
using Shop.Application.Admin;

namespace Shop.Api.Controllers;

[Route("api/v1/store/consultations")]
[Tags("Store")]
[AllowAnonymous]
[StorefrontApi]
[StorefrontEndpoint]
public sealed class StoreConsultationsController(IConsultationService consultations) : ApiControllerBase
{
    [HttpPost]
    [ValidateRequest<CreateConsultationRequest>]
    [EnableRateLimiting(StoreEndpointsPolicies.Consultation)]
    public async Task<IActionResult> Submit([FromBody] CreateConsultationRequest request, CancellationToken ct)
    {
        await consultations.SubmitAsync(request, ct);
        return Http(Results.Ok(true));
    }
}
