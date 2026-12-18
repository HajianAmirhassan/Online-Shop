using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Application.Catalog;
using Shop.Domain.Security;

namespace Shop.Api.Controllers;

[Route("api/v1/admin/attributes")]
[Tags("Admin catalog")]
[Authorize]
public sealed class AdminAttributesController(ICatalogAdminService catalog) : ApiControllerBase
{
    [HttpGet]
    [Authorize(Policy = Permissions.CatalogView)]
    public async Task<IActionResult> List(CancellationToken ct) =>
        Http(Results.Ok(await catalog.GetAttributesAsync(ct)));

    [HttpPost]
    [Authorize(Policy = Permissions.CatalogCreate)]
    [ValidateRequest<CreateAttributeRequest>]
    public async Task<IActionResult> Create([FromBody] CreateAttributeRequest request, CancellationToken ct) =>
        Http(await catalog.CreateAttributeAsync(request, ct), item => Results.Created($"/api/v1/admin/attributes/{item.Id}", item));

    [HttpPut("{id:int}")]
    [Authorize(Policy = Permissions.CatalogUpdate)]
    [ValidateRequest<UpdateAttributeRequest>]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateAttributeRequest request, CancellationToken ct) =>
        Http(await catalog.UpdateAttributeAsync(id, request, ct), Results.Ok);

    [HttpPost("{id:int}/options")]
    [Authorize(Policy = Permissions.CatalogUpdate)]
    [ValidateRequest<AttributeOptionRequest>]
    public async Task<IActionResult> AddOption(int id, [FromBody] AttributeOptionRequest request, CancellationToken ct) =>
        Http(await catalog.AddAttributeOptionAsync(id, request, ct), o => Results.Created($"/api/v1/admin/attributes/{id}", o));
}
