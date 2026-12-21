using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Api.Infrastructure;
using Shop.Application.Admin;
using Shop.Application.Common;
using Shop.Domain.Customers;
using Shop.Domain.Security;

namespace Shop.Api.Controllers;

[Route("api/v1/admin/consultations")]
[Tags("Admin consultations")]
[Authorize]
public sealed class AdminConsultationsController(IConsultationService consultations, ICurrentUser currentUser) : ApiControllerBase
{
    [HttpGet]
    [Authorize(Policy = Permissions.OrdersView)]
    public async Task<IActionResult> List([FromQuery] string? status, [FromQuery] int page = 1, CancellationToken ct = default)
    {
        if (status is not (null or "" or "new" or "contacted" or "closed")) return BadRequest();
        ConsultationStatus? filter = status switch
        {
            "new" => ConsultationStatus.New,
            "contacted" => ConsultationStatus.Contacted,
            "closed" => ConsultationStatus.Closed,
            _ => null,
        };
        return Http(Results.Ok(await consultations.ListAsync(filter, page, ct)));
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = Permissions.OrdersUpdate)]
    [ValidateRequest<UpdateConsultationRequest>]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateConsultationRequest request, CancellationToken ct) =>
        Http(await consultations.UpdateAsync(id, request, currentUser.UserId, ct), Results.Ok);
}
