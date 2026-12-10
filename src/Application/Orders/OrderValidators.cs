using FluentValidation;
using Shop.Domain.Common;
using Shop.Domain.Orders;

namespace Shop.Application.Orders;

public sealed class AddCartItemRequestValidator : AbstractValidator<AddCartItemRequest>
{
    public AddCartItemRequestValidator()
    {
        RuleFor(x => x.VariantId).GreaterThan(0);
        RuleFor(x => x.Quantity).InclusiveBetween(1, 1000);
    }
}

public sealed class UpdateCartItemRequestValidator : AbstractValidator<UpdateCartItemRequest>
{
    public UpdateCartItemRequestValidator()
    {
        RuleFor(x => x.Quantity).InclusiveBetween(0, 1000);
    }
}

public sealed class PlaceOrderRequestValidator : AbstractValidator<PlaceOrderRequest>
{
    public PlaceOrderRequestValidator()
    {
        RuleFor(x => x.FullName).Must(v => LengthBetween(v, 3, Order.NameMaxLength)).WithMessage("api.validation.order-full-name");
        RuleFor(x => x.Mobile).Must(v => IranianMobile.TryNormalize(v, out _)).WithMessage("api.validation.order-mobile");
        RuleFor(x => x.FulfillmentMethod).IsInEnum().WithMessage("api.validation.order-fulfillment-method");

        // Province, city, address and postal code are needed only when the order is shipped; a pickup order ignores them.
        When(x => x.FulfillmentMethod == FulfillmentMethod.Shipping, () =>
        {
            RuleFor(x => x.Province).Must(v => LengthBetween(v, 2, Order.ProvinceMaxLength)).WithMessage("api.validation.order-province");
            RuleFor(x => x.City).Must(v => LengthBetween(v, 2, Order.CityMaxLength)).WithMessage("api.validation.order-city");
            RuleFor(x => x.Address).Must(v => LengthBetween(v, 10, Order.AddressMaxLength)).WithMessage("api.validation.order-address");
            RuleFor(x => x.PostalCode).Must(v => PostalCodes.TryNormalize(v, out _)).WithMessage("api.validation.order-postal-code");
        });
        RuleFor(x => x.Note).Must(v => v is null || PersianText.NormalizeLetters(v).Length <= Order.NoteMaxLength)
            .WithMessage(Msg.Of("api.validation.order-note-max", ("max", Order.NoteMaxLength)));
        RuleFor(x => x.PaymentMethod).IsInEnum().WithMessage("api.validation.order-payment-method");
        RuleFor(x => x.ExpectedTotal).GreaterThanOrEqualTo(0);
    }

    private static bool LengthBetween(string? value, int min, int max) =>
        PersianText.NormalizeLetters(value).Length is var n && n >= min && n <= max;
}

public sealed class TransferReferenceRequestValidator : AbstractValidator<TransferReferenceRequest>
{
    public TransferReferenceRequestValidator()
    {
        RuleFor(x => x.Tracking).Must(v => PersianText.Normalize(Digits.ToLatin(v)).Length is var n && n >= 4 && n <= Order.TrackingMaxLength)
            .WithMessage("api.validation.transfer-tracking");
        RuleFor(x => x.Time).Must(v => PersianText.Normalize(Digits.ToLatin(v)).Length is var n && n >= 1 && n <= Order.TransferTimeMaxLength)
            .WithMessage("api.validation.transfer-time");
        RuleFor(x => x.CardLast4).Must(v => Digits.ToLatin(v) is { Length: 4 } d && d.All(char.IsAsciiDigit))
            .WithMessage("api.validation.transfer-card-last");
    }
}

public sealed class SetShipmentDetailsRequestValidator : AbstractValidator<SetShipmentDetailsRequest>
{
    public SetShipmentDetailsRequestValidator()
    {
        RuleFor(x => x.Carrier).Must(v => IsValidText(v, Order.ShipmentCarrierMaxLength))
            .WithMessage("api.validation.shipment-carrier");
        RuleFor(x => x.TrackingNumber).Must(v => IsValidText(Digits.ToLatin(v), Order.ShipmentTrackingNumberMaxLength))
            .WithMessage("api.validation.shipment-tracking-number");
    }

    private static bool IsValidText(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value)
        && value.Length <= maxLength
        && value.Any(c => !char.IsControl(c));
}

public static class PostalCodes
{
    public static bool TryNormalize(string? input, out string postalCode)
    {
        postalCode = Digits.ToLatin(input);
        return string.IsNullOrWhiteSpace(input) || (postalCode.Length == 10 && postalCode.All(char.IsAsciiDigit));
    }
}
