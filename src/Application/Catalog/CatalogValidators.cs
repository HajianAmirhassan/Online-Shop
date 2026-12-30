using FluentValidation;
using Shop.Domain.Catalog;
using Shop.Domain.Common;

namespace Shop.Application.Catalog;

internal static class CatalogRules
{
    /// <summary>Length is checked after normalization, so a name of only spaces/ZWNJ is empty.</summary>
    public static IRuleBuilderOptions<T, string?> PersianName<T>(this IRuleBuilder<T, string?> rule, int maxLength) =>
        rule.Must(v => PersianText.Normalize(v).Length is var n && n > 0 && n <= maxLength)
            .WithMessage(Msg.Of("api.validation.required-max-length", ("maxLength", maxLength)));

    public static IRuleBuilderOptions<T, string?> ValidSlug<T>(this IRuleBuilder<T, string?> rule) =>
        rule.Must(Slug.IsValid)
            .WithMessage(Msg.Of("api.validation.slug-format", ("max", Slug.MaxLength)));
}

public sealed class CategoryRequestValidator : AbstractValidator<CategoryRequest>
{
    public CategoryRequestValidator()
    {
        RuleFor(x => x.Name).PersianName(Category.NameMaxLength);
        RuleFor(x => x.Description).MaximumLength(Category.DescriptionMaxLength);
        // Slug is only read on create (the service rejects a missing one there); validate its shape when present.
        RuleFor(x => x.Slug).ValidSlug().When(x => x.Slug is not null);
    }
}

public sealed class BrandRequestValidator : AbstractValidator<BrandRequest>
{
    public BrandRequestValidator()
    {
        RuleFor(x => x.Name).PersianName(Brand.NameMaxLength);
        RuleFor(x => x.Slug).ValidSlug().When(x => x.Slug is not null);
    }
}

public sealed class AttributeOptionRequestValidator : AbstractValidator<AttributeOptionRequest>
{
    public AttributeOptionRequestValidator()
    {
        RuleFor(x => x.Value).PersianName(AttributeOption.ValueMaxLength);
        RuleFor(x => x.Slug).ValidSlug();
    }
}

public sealed class CreateAttributeRequestValidator : AbstractValidator<CreateAttributeRequest>
{
    public CreateAttributeRequestValidator()
    {
        RuleFor(x => x.Name).PersianName(AttributeDefinition.NameMaxLength);
        RuleFor(x => x.Code).Must(code => AttributeDefinition.IsValidCode(code) && !ProductListQuery.ReservedKeys.Contains(code))
            .WithMessage("api.validation.attribute-code");
    }
}

public sealed class UpdateAttributeRequestValidator : AbstractValidator<UpdateAttributeRequest>
{
    public UpdateAttributeRequestValidator() => RuleFor(x => x.Name).PersianName(AttributeDefinition.NameMaxLength);
}

public sealed class VariantFieldsValidator : AbstractValidator<IVariantFields>
{
    public VariantFieldsValidator()
    {
        RuleFor(x => x.Sku).Must(ProductVariant.IsValidSku)
            .WithMessage(Msg.Of("api.validation.sku-format", ("max", ProductVariant.SkuMaxLength)));
        RuleFor(x => x.Price).InclusiveBetween(1, ProductVariant.MaxPrice);
        RuleFor(x => x.CompareAtPrice).Must((x, c) => c is null || (c > x.Price && c <= ProductVariant.MaxPrice))
            .WithMessage("api.validation.compare-at-price");
        RuleFor(x => x.Stock).InclusiveBetween(0, ProductVariant.MaxStock);
    }
}

public sealed class VariantRequestValidator : AbstractValidator<VariantRequest>
{
    public VariantRequestValidator()
    {
        Include(new VariantFieldsValidator());
        RuleFor(x => x.LowStockThreshold).InclusiveBetween(0, ProductVariant.MaxStock);
    }
}

public sealed class UpdateVariantRequestValidator : AbstractValidator<UpdateVariantRequest>
{
    public UpdateVariantRequestValidator()
    {
        RuleFor(x => x.LowStockThreshold).InclusiveBetween(0, ProductVariant.MaxStock);
        Include(new VariantFieldsValidator());
        RuleFor(x => x.RowVersion).NotEmpty();
    }
}

public sealed class ProductRequestValidator : AbstractValidator<ProductRequest>
{
    public ProductRequestValidator()
    {
        RuleFor(x => x.CategoryId).GreaterThan(0);
        RuleFor(x => x.Name).PersianName(Product.NameMaxLength);
        RuleFor(x => x.Description).MaximumLength(Product.DescriptionMaxLength);
        RuleFor(x => x.SearchKeywords).MaximumLength(Product.SearchKeywordsMaxLength);
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Slug).ValidSlug().When(x => x.Slug is not null);
        RuleForEach(x => x.Variants).SetValidator(new VariantRequestValidator());
    }
}

public sealed class ProductBatchUpdateItemValidator : AbstractValidator<ProductBatchUpdateItem>
{
    public ProductBatchUpdateItemValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0);
        RuleFor(x => x.CategoryId).GreaterThan(0);
        RuleFor(x => x.Name).PersianName(Product.NameMaxLength);
        RuleFor(x => x.Description).MaximumLength(Product.DescriptionMaxLength);
        RuleFor(x => x.Status).IsInEnum();
    }
}

public sealed class ProductStatusUpdateRequestValidator : AbstractValidator<ProductStatusUpdateRequest>
{
    public ProductStatusUpdateRequestValidator()
    {
        RuleFor(x => x.Ids)
            .Must(ids => ids is { Count: > 0 and <= ProductBatchUpdateRequest.MaxItems })
            .WithMessage("api.validation.batch-size");
        RuleFor(x => x.Ids)
            .Must(ids => ids is not null && ids.Distinct().Count() == ids.Count)
            .WithMessage("api.validation.ids-unique");
        RuleFor(x => x.Status).IsInEnum();
    }
}

public sealed class ProductBatchUpdateRequestValidator : AbstractValidator<ProductBatchUpdateRequest>
{
    public ProductBatchUpdateRequestValidator()
    {
        RuleFor(x => x.Products)
            .Must(products => products is { Count: > 0 and <= ProductBatchUpdateRequest.MaxItems })
            .WithMessage("api.validation.batch-size");
        RuleFor(x => x.Products)
            .Must(products => products is not null && products.Select(p => p.Id).Distinct().Count() == products.Count)
            .WithMessage("api.validation.ids-unique");
        RuleForEach(x => x.Products).SetValidator(new ProductBatchUpdateItemValidator());
    }
}

public sealed class ProductAttributesRequestValidator : AbstractValidator<ProductAttributesRequest>
{
    public ProductAttributesRequestValidator()
    {
        RuleFor(x => x.Values).NotNull();
        RuleForEach(x => x.Values).ChildRules(value =>
        {
            value.RuleFor(v => v).Must(v => (v.OptionId is null) != (v.Text is null))
                .WithMessage("api.validation.option-or-text");
            value.RuleFor(v => v.Text).PersianName(ProductAttributeValue.TextMaxLength).When(v => v.Text is not null);
        });
    }
}

public sealed class ImageOrderRequestValidator : AbstractValidator<ImageOrderRequest>
{
    public ImageOrderRequestValidator()
    {
        RuleFor(x => x.ImageIds).NotNull().Must(ids => ids.Distinct().Count() == ids.Count).WithMessage("api.validation.ids-unique");
    }
}
