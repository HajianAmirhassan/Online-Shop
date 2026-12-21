using Microsoft.EntityFrameworkCore;
using Shop.Application.Admin;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Domain.Common;
using Shop.Domain.Customers;
using Shop.Domain.Orders;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Orders;

internal sealed class ConsultationService(ShopDbContext db, TimeProvider clock) : IConsultationService
{
    public async Task SubmitAsync(CreateConsultationRequest request, CancellationToken ct)
    {
        IranianMobile.TryNormalize(request.Mobile, out var mobile);
        var details = PersianText.NormalizeLetters(request.Details);
        var now = clock.GetUtcNow().UtcDateTime;
        db.ConsultationRequests.Add(new ConsultationRequest
        {
            FullName = PersianText.Normalize(request.FullName), Mobile = mobile, Details = details, CreatedAtUtc = now,
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task<PagedList<ConsultationDto>> ListAsync(ConsultationStatus? status, int page, CancellationToken ct)
    {
        const int pageSize = 25;
        page = Math.Clamp(page, 1, int.MaxValue / pageSize);
        var query = db.ConsultationRequests.AsNoTracking();
        if (status.HasValue) query = query.Where(r => r.Status == status.Value);
        var total = await query.CountAsync(ct);
        var items = await query.OrderBy(r => r.Status).ThenBy(r => r.CreatedAtUtc).ThenBy(r => r.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new ConsultationDto(r.Id, r.FullName, r.Mobile, r.Details, r.Status, r.CreatedAtUtc, r.UpdatedAtUtc, r.RowVersion))
            .ToListAsync(ct);
        return new(items, page, pageSize, total);
    }

    public async Task<Result<bool>> UpdateAsync(int id, UpdateConsultationRequest request, Guid? userId, CancellationToken ct)
    {
        var entry = await db.ConsultationRequests.SingleOrDefaultAsync(r => r.Id == id, ct);
        if (entry is null) return Error.NotFound("consultation_not_found", "api.error.requested-item-not-found");
        db.Entry(entry).Property(r => r.RowVersion).OriginalValue = request.RowVersion;
        entry.Status = request.Status;
        entry.UpdatedAtUtc = clock.GetUtcNow().UtcDateTime;
        entry.UpdatedByUserId = userId;
        await db.SaveChangesAsync(ct);
        return true;
    }
}
