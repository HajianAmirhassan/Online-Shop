using FluentValidation;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Domain.Customers;
using Shop.Domain.Orders;

namespace Shop.Application.Admin;

public sealed record CreateConsultationRequest(string FullName, string Mobile, string Details);
public sealed record UpdateConsultationRequest(ConsultationStatus Status, byte[] RowVersion);
public sealed record ConsultationDto(int Id, string FullName, string Mobile, string Details, ConsultationStatus Status,
    DateTime CreatedAtUtc, DateTime? UpdatedAtUtc, byte[] RowVersion);

public interface IConsultationService
{
    Task SubmitAsync(CreateConsultationRequest request, CancellationToken ct);
    Task<PagedList<ConsultationDto>> ListAsync(ConsultationStatus? status, int page, CancellationToken ct);
    Task<Result<bool>> UpdateAsync(int id, UpdateConsultationRequest request, Guid? userId, CancellationToken ct);
}

public sealed class CreateConsultationRequestValidator : AbstractValidator<CreateConsultationRequest>
{
    public CreateConsultationRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(ConsultationRequest.NameMaxLength);
        RuleFor(x => x.Mobile).NotEmpty().MaximumLength(32).Must(v => IranianMobile.TryNormalize(v, out _)).WithMessage("api.validation.order-mobile");
        RuleFor(x => x.Details).NotEmpty().MaximumLength(ConsultationRequest.DetailsMaxLength);
    }
}

public sealed class UpdateConsultationRequestValidator : AbstractValidator<UpdateConsultationRequest>
{
    public UpdateConsultationRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.RowVersion).Must(v => v is { Length: 8 });
    }
}
