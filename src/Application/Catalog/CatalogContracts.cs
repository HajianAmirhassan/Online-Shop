using Shop.Domain.Catalog;

namespace Shop.Application.Catalog;

public sealed record PagedList<T>(IReadOnlyList<T> Items, int Page, int PageSize, int Total);

// ---- Public read model ----

/// <summary>Every public DTO carries <c>Path</c>, the entity's CURRENT public URL path: links are never built from slugs (docs/11 C.1 #4).</summary>
public sealed record CategoryLinkDto(string Slug, string Name, string Path);

public sealed record CategoryTreeDto(string Slug, string Name, string Path, IReadOnlyList<CategoryLinkDto> Children);

public sealed record CategoryDetailDto(
    string Slug, string Name, string Path, string? Description, CategoryLinkDto? Parent, IReadOnlyList<CategoryLinkDto> Children,
    ImageDto? Cover = null);

public sealed record BrandDto(string Slug, string Name);

public sealed record ImageDto(string Url, string Alt);

/// <summary>
/// Card in a listing. Price/compare-at are those of the cheapest active variant. <see cref="SingleVariantId"/> is set only when
/// the product has exactly one active variant (no choice to make), so the storefront can offer a one-click add to cart.
/// </summary>
/// <param name="SecondImage">The product's second photo, if it has one: the home page card swaps to it on hover.</param>
public sealed record ProductCardDto(
    string Slug, string Name, string Path, string? Brand, long Price, long? CompareAtPrice, bool InStock, ImageDto? Image, int? SingleVariantId = null,
    ImageDto? SecondImage = null);

public sealed record FacetOptionDto(string Slug, string Value, int Count);

public sealed record AttributeFacetDto(string Code, string Name, string? Unit, IReadOnlyList<FacetOptionDto> Options);

public sealed record PriceRangeDto(long Min, long Max);

/// <summary>
/// Facet counts for one facet ignore that facet's own selection (OR within a facet), but respect every other filter.
/// Options with zero matching products are left out.
/// </summary>
public sealed record ProductFacetsDto(
    IReadOnlyList<FacetOptionDto> Brands, IReadOnlyList<AttributeFacetDto> Attributes, PriceRangeDto? Price);

public sealed record ProductListDto(
    IReadOnlyList<ProductCardDto> Items, int Page, int PageSize, int Total, ProductFacetsDto Facets, bool FuzzyMatched = false);

public sealed record VariantDto(
    int Id, string Sku, long Price, long? CompareAtPrice, bool InStock, IReadOnlyDictionary<string, string> Attributes);

public sealed record AxisOptionDto(string Slug, string Value);

public sealed record VariantAxisDto(string Code, string Name, string? Unit, IReadOnlyList<AxisOptionDto> Options);

public sealed record SpecDto(string Code, string Name, string Value, string? Unit);

public sealed record ProductDetailDto(
    string Slug,
    string Name,
    string Path,
    string? Description,
    string Status,
    BrandDto? Brand,
    IReadOnlyList<CategoryLinkDto> Breadcrumb,
    IReadOnlyList<ImageDto> Images,
    IReadOnlyList<VariantAxisDto> Axes,
    IReadOnlyList<VariantDto> Variants,
    IReadOnlyList<SpecDto> Specs,
    DateTime UpdatedAtUtc,
    long ViewCount);

public sealed record ProductViewCountDto(long ViewCount);

public sealed record SitemapEntryDto(string Slug, string Path, DateTime? UpdatedAtUtc);

public sealed record SitemapImageDto(string Url, string Title);

public sealed record SitemapProductEntryDto(string Slug, string Path, DateTime? UpdatedAtUtc, IReadOnlyList<SitemapImageDto> Images);

public sealed record CatalogSitemapDto(IReadOnlyList<SitemapEntryDto> Categories, IReadOnlyList<SitemapProductEntryDto> Products);

public enum ProductSort
{
    Newest,
    PriceAsc,
    PriceDesc,

    /// <summary>Most units sold (cancelled orders excluded); products with equal sales are ranked by views.</summary>
    BestSelling,

    /// <summary>Largest percentage off first, by the variant whose price the card shows.</summary>
    Discount,
}

/// <summary>Parsed listing query. <see cref="Attributes"/>: attribute code → option slugs (OR within a code, AND across codes).</summary>
public sealed record ProductListQuery(
    string? Category = null,
    string? Q = null,
    IReadOnlyList<string>? Brands = null,
    IReadOnlyDictionary<string, IReadOnlyList<string>>? Attributes = null,
    long? MinPrice = null,
    long? MaxPrice = null,
    bool InStock = false,
    ProductSort Sort = ProductSort.Newest,
    int Page = 1,
    int PageSize = ProductListQuery.DefaultPageSize,
    bool Discounted = false)
{
    public const int DefaultPageSize = 24;
    public const int MaxPageSize = 60;
    public const int QMaxLength = 100;

    /// <summary>Query-string keys with a fixed meaning; every other key is treated as an attribute code.</summary>
    public static readonly IReadOnlySet<string> ReservedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "category", "q", "brand", "minPrice", "maxPrice", "inStock", "discounted", "sort", "page", "pageSize",
    };
}

// ---- Admin ----

/// <summary>Create: <see cref="Path"/> is the public URL path (default: the slug-based one); on update it is ignored (use the routes endpoint).</summary>
public sealed record CategoryRequest(
    string Name, string? Slug, int? ParentId, string? Description, int SortOrder, bool IsActive,
    string? Path = null, CategoryCoverRequest? Cover = null, CategoryFiltersRequest? Filters = null);

public sealed record CategoryFiltersRequest(IReadOnlyList<string>? Codes);

/// <summary>Omitting the cover preserves it on update. An explicit null media ID removes the cover.</summary>
public sealed record CategoryCoverRequest(int? MediaId);

public sealed record AdminCategoryCoverDto(int Id, string Url, int Width, int Height);

public sealed record AdminCategoryDto(
    int Id, string Slug, string Name, int? ParentId, string? Description, int SortOrder, bool IsActive, AdminCategoryCoverDto? Cover = null, IReadOnlyList<string>? FilterCodes = null);

public sealed record BrandRequest(string Name, string? Slug, bool IsActive);

public sealed record AdminBrandDto(int Id, string Slug, string Name, bool IsActive);

public sealed record AttributeOptionRequest(string Value, string Slug, int SortOrder);
public sealed record CreateAttributeRequest(string Code, string Name, bool IsFilterable, int SortOrder);
public sealed record UpdateAttributeRequest(string Name, bool IsFilterable, int SortOrder);

public sealed record AdminAttributeOptionDto(int Id, string Value, string Slug, int SortOrder);

public sealed record AdminAttributeDto(
    int Id, string Code, string Name, string? Unit, AttributeType Type, bool IsFilterable, IReadOnlyList<AdminAttributeOptionDto> Options, int SortOrder = 0);

public interface IVariantFields
{
    string Sku { get; }
    long Price { get; }
    long? CompareAtPrice { get; }
    int Stock { get; }
}

public sealed record VariantRequest(string Sku, long Price, long? CompareAtPrice, int Stock, bool IsActive, int SortOrder, long? CostPrice = null, int? LowStockThreshold = null)
    : IVariantFields;

/// <summary>
/// Update of a variant; <see cref="RowVersion"/> is the value last read, so a concurrent change is a 409. Every sale moves it
/// too: with <see cref="DetailsVersion"/> and <see cref="LoadedStock"/> (the stock last read) an edit that leaves the stock
/// alone is saved anyway and keeps the current stock.
/// </summary>
public sealed record UpdateVariantRequest(
    string Sku, long Price, long? CompareAtPrice, int Stock, bool IsActive, int SortOrder, byte[] RowVersion, long? CostPrice = null, int? LowStockThreshold = null,
    string? DetailsVersion = null, int? LoadedStock = null) : IVariantFields;

/// <summary>
/// Create: slug is set here only. Update: <see cref="Slug"/> and <see cref="Variants"/> are ignored; with
/// <see cref="DetailsVersion"/> (the value last read) an edit over someone else's is a 409.
/// </summary>
public sealed record ProductRequest(
    int CategoryId, int? BrandId, string Name, string? Slug, string? Description, ProductStatus Status,
    IReadOnlyList<VariantRequest>? Variants, string? Path = null, string? SearchKeywords = null, string? DetailsVersion = null);

public sealed record ProductBatchUpdateItem(
    int Id, int CategoryId, int? BrandId, string Name, string? Description, ProductStatus Status);

public sealed record ProductBatchUpdateRequest(IReadOnlyList<ProductBatchUpdateItem> Products)
{
    public const int MaxItems = 100;
}

public sealed record ProductBatchUpdateResult(int UpdatedCount);

/// <summary>One status for several products; everything else about them stays as it is. The result counts those that changed.</summary>
public sealed record ProductStatusUpdateRequest(IReadOnlyList<int> Ids, ProductStatus Status);

public sealed record AttributeValueRequest(int AttributeId, int? VariantId, int? OptionId, string? Text);

/// <summary>Replaces the whole set; with <see cref="AttributesVersion"/> (the value last read) a save over someone else's is a 409.</summary>
public sealed record ProductAttributesRequest(IReadOnlyList<AttributeValueRequest> Values, string? AttributesVersion = null);

public sealed record ImageOrderRequest(IReadOnlyList<int> ImageIds);

/// <summary><see cref="DetailsVersion"/> covers every editable value except the stock.</summary>
public sealed record AdminVariantDto(
    int Id, string Sku, long Price, long? CompareAtPrice, int Stock, bool IsActive, int SortOrder, byte[] RowVersion, string DetailsVersion,
    long? CostPrice = null, int? LowStockThreshold = null);

public sealed record AdminImageDto(int Id, string Url, string Alt, int SortOrder);

public sealed record AdminAttributeValueDto(int AttributeId, int? VariantId, int? OptionId, string? Text);

public sealed record AdminProductDto(
    int Id,
    string Slug,
    string Name,
    string? Description,
    int CategoryId,
    int? BrandId,
    ProductStatus Status,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    IReadOnlyList<AdminVariantDto> Variants,
    IReadOnlyList<AdminImageDto> Images,
    IReadOnlyList<AdminAttributeValueDto> Attributes,
    string DetailsVersion,
    string AttributesVersion,
    string? SearchKeywords = null);

public sealed record AdminLowStockVariantDto
{
    public int ProductId { get; init; }
    public required string ProductName { get; init; }
    public int VariantId { get; init; }
    public required string Sku { get; init; }
    public int Stock { get; init; }
    public int Threshold { get; init; }
}

public sealed record AdminProductListItemDto(
    int Id, string Slug, string Name, ProductStatus Status, string Category, string? Brand,
    int VariantCount, long? MinPrice, int TotalStock, long ViewCount, DateTime UpdatedAtUtc);

public sealed record ImageUpload(Stream Content, string FileName, string ContentType, long Length, string? Alt);
