using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Application.Routing;
using Shop.Domain.Catalog;
using Shop.Domain.Common;
using Shop.Domain.Orders;
using Shop.Domain.Routing;
using Shop.Infrastructure.Persistence;
using Shop.Infrastructure.Reviews;

namespace Shop.Infrastructure.Catalog;

internal sealed class CatalogService(ShopDbContext db, IMediaStorage media, IRouteTable routes, Shop.Application.Search.ICatalogSearch search) : ICatalogService
{
    private static readonly Error CategoryNotFound = Error.NotFound("category_not_found", "api.error.category-not-found-short");
    private static readonly Error ProductNotFound = Error.NotFound("product_not_found", "api.error.product-not-found-short");

    /// <summary>Displayed price of a product: its cheapest active variant.</summary>
    private static readonly Expression<Func<Product, long?>> MinPrice =
        p => p.Variants.Where(v => v.IsActive).Min(v => (long?)v.Price);

    public async Task<IReadOnlyList<CategoryTreeDto>> GetCategoryTreeAsync(CancellationToken ct)
    {
        var visible = await VisibleCategoriesAsync(ct);
        return visible.Where(c => c.ParentId is null)
            .Select(root => new CategoryTreeDto(root.Slug, root.Name, CategoryPath(root), ChildrenOf(visible, root.Id)))
            .ToList();
    }

    public async Task<Result<CategoryDetailDto>> GetCategoryAsync(string slug, CancellationToken ct)
    {
        var visible = await VisibleCategoriesAsync(ct);
        var category = visible.SingleOrDefault(c => c.Slug == slug);
        if (category is null)
        {
            return CategoryNotFound;
        }

        var parent = visible.SingleOrDefault(c => c.Id == category.ParentId);
        var coverPath = category.CoverMediaId is { } coverId
            ? await db.SiteMedia.Where(m => m.Id == coverId).Select(m => m.Path).SingleOrDefaultAsync(ct)
            : null;
        return new CategoryDetailDto(
            category.Slug,
            category.Name,
            CategoryPath(category),
            category.Description,
            parent is null ? null : new CategoryLinkDto(parent.Slug, parent.Name, CategoryPath(parent)),
            ChildrenOf(visible, category.Id),
            coverPath is null ? null : new ImageDto(media.GetUrl(coverPath), category.Name));
    }

    public async Task<IReadOnlyList<BrandDto>> GetBrandsAsync(CancellationToken ct) =>
        await db.Brands.AsNoTracking()
            .Where(b => b.IsActive)
            .OrderBy(b => b.Name)
            .Select(b => new BrandDto(b.Slug, b.Name))
            .ToListAsync(ct);

    public async Task<Result<ProductListDto>> GetProductsAsync(ProductListQuery query, CancellationToken ct)
    {
        List<int>? categoryIds = null;
        string[]? filterCodes = null;
        if (query.Category is not null)
        {
            var visible = await VisibleCategoriesAsync(ct);
            var category = visible.SingleOrDefault(c => c.Slug == query.Category);
            if (category is null)
            {
                return CategoryNotFound;
            }

            // A root category also lists its subcategories' products.
            categoryIds = [category.Id, .. visible.Where(c => c.ParentId == category.Id).Select(c => c.Id)];
            filterCodes = category.FilterCodes?.Split(',', StringSplitOptions.RemoveEmptyEntries);
        }

        var brands = await db.Brands.AsNoTracking().Where(b => b.IsActive).Select(b => new { b.Id, b.Slug, b.Name }).ToListAsync(ct);
        var attributes = await db.Attributes.AsNoTracking()
            .Where(a => a.IsFilterable && a.Type == AttributeType.Option)
            .Include(a => a.Options)
            .OrderBy(a => a.SortOrder)
            .ToListAsync(ct);

        if (filterCodes is not null)
        {
            attributes = attributes.Where(a => filterCodes.Contains(a.Code)).OrderBy(a => Array.IndexOf(filterCodes, a.Code)).ToList();
        }

        var filter = new ListFilter
        {
            CategoryIds = categoryIds,
            Tokens = PersianText.SearchKey(query.Q).Split(' ', StringSplitOptions.RemoveEmptyEntries),
            InStock = query.InStock,
            Discounted = query.Discounted,
            MinPrice = query.MinPrice,
            MaxPrice = query.MaxPrice,
            // Unknown slugs simply match nothing: brand=unknown gives an empty list, like any filter with no matches.
            BrandIds = query.Brands is { Count: > 0 } wanted
                ? brands.Where(b => wanted.Contains(b.Slug)).Select(b => b.Id).ToList()
                : null,
            // Unknown attribute codes are ignored (they may be tracking parameters); unknown option slugs match nothing.
            Attributes = (query.Attributes ?? new Dictionary<string, IReadOnlyList<string>>())
                .Select(pair => (Attribute: attributes.SingleOrDefault(a => a.Code == pair.Key), Slugs: pair.Value))
                .Where(x => x.Attribute is not null && x.Slugs.Count > 0)
                .ToDictionary(
                    x => x.Attribute!.Id,
                    x => x.Attribute!.Options.Where(o => x.Slugs.Contains(o.Slug)).Select(o => (int?)o.Id).ToList()),
        };

        var matching = Apply(filter, except: null);
        var total = await matching.CountAsync(ct);

        // Nothing contains the typed words: offer the nearest spellings (typo tolerance) instead of an empty page. The ids come from
        // the in-memory index; the same filters, facets and sorting then apply to them as to any other listing.
        var fuzzyMatched = false;
        if (total == 0 && filter.Tokens.Length > 0)
        {
            var fuzzyIds = await search.FuzzyProductIdsAsync(query.Q, 200, ct);
            if (fuzzyIds.Count > 0)
            {
                filter = filter.WithFuzzy(fuzzyIds.ToList());
                matching = Apply(filter, except: null);
                total = await matching.CountAsync(ct);
                fuzzyMatched = total > 0;
            }
        }

        var ordered = query.Sort switch
        {
            ProductSort.PriceAsc => matching.OrderBy(MinPrice).ThenBy(p => p.Id),
            ProductSort.PriceDesc => matching.OrderByDescending(MinPrice).ThenBy(p => p.Id),
            ProductSort.BestSelling => ByUnitsSold(matching),
            ProductSort.Discount => matching
                .OrderByDescending(p => p.Variants.Where(v => v.IsActive).OrderBy(v => v.Price).ThenBy(v => v.Id)
                    .Select(v => v.CompareAtPrice > v.Price ? (double)(v.CompareAtPrice.Value - v.Price) / v.CompareAtPrice.Value : 0).First())
                .ThenByDescending(p => p.Id),
            _ => matching.OrderByDescending(p => p.CreatedAtUtc).ThenByDescending(p => p.Id),
        };

        var rows = await ordered
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(p => new
            {
                p.Id,
                p.Slug,
                p.Name,
                Brand = db.Brands.Where(b => b.Id == p.BrandId).Select(b => b.Name).FirstOrDefault(),
                Cheapest = p.Variants.Where(v => v.IsActive).OrderBy(v => v.Price).ThenBy(v => v.Id)
                    .Select(v => new { v.Price, v.CompareAtPrice }).First(),
                InStock = p.Variants.Any(v => v.IsActive && v.Stock > 0),
                Image = p.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i => new { i.Path, i.Alt }).FirstOrDefault(),
                SecondImage = p.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Skip(1).Select(i => new { i.Path, i.Alt }).FirstOrDefault(),
                SingleVariantId = p.Variants.Count(v => v.IsActive) == 1 ? p.Variants.First(v => v.IsActive).Id : (int?)null,
            })
            .ToListAsync(ct);

        var items = rows.Select(r => new ProductCardDto(
                r.Slug, r.Name, routes.PathOf(RouteTargetTypes.Product, r.Id, r.Slug), r.Brand, r.Cheapest.Price, r.Cheapest.CompareAtPrice, r.InStock,
                r.Image is null ? null : new ImageDto(media.GetUrl(r.Image.Path), r.Image.Alt), r.SingleVariantId,
                r.SecondImage is null ? null : new ImageDto(media.GetUrl(r.SecondImage.Path), r.SecondImage.Alt)))
            .ToList();

        var brandCounts = await Apply(filter, except: Facet.Brand)
            .Where(p => p.BrandId != null)
            .GroupBy(p => p.BrandId!.Value)
            .Select(g => new { BrandId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.BrandId, x => x.Count, ct);
        var brandFacet = brands.Where(b => brandCounts.ContainsKey(b.Id))
            .OrderBy(b => b.Name)
            .Select(b => new FacetOptionDto(b.Slug, b.Name, brandCounts[b.Id]))
            .ToList();

        var attributeFacets = await AttributeFacetsAsync(filter, attributes, ct);
        var price = await PriceRangeAsync(filter, ct);

        return new ProductListDto(items, query.Page, query.PageSize, total, new ProductFacetsDto(brandFacet, attributeFacets, price), fuzzyMatched);
    }

    public async Task<Result<ProductDetailDto>> GetProductAsync(string slug, CancellationToken ct)
    {
        var product = await db.Products.AsNoTracking()
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .Include(p => p.AttributeValues)
            .AsSplitQuery()
            .SingleOrDefaultAsync(p => p.Slug == slug && p.Status != ProductStatus.Draft, ct);
        if (product is null)
        {
            return ProductNotFound;
        }

        var brand = product.BrandId is null
            ? null
            : await db.Brands.AsNoTracking().Where(b => b.Id == product.BrandId).Select(b => new BrandDto(b.Slug, b.Name)).SingleAsync(ct);

        var breadcrumb = new List<CategoryLinkDto>();
        var category = await db.Categories.AsNoTracking().SingleAsync(c => c.Id == product.CategoryId, ct);
        if (category.ParentId is { } parentId)
        {
            var parent = await db.Categories.AsNoTracking().SingleAsync(c => c.Id == parentId, ct);
            breadcrumb.Add(new CategoryLinkDto(parent.Slug, parent.Name, CategoryPath(parent)));
        }

        breadcrumb.Add(new CategoryLinkDto(category.Slug, category.Name, CategoryPath(category)));

        var attributeIds = product.AttributeValues.Select(v => v.AttributeId).Distinct().ToList();
        var attributes = await db.Attributes.AsNoTracking()
            .Where(a => attributeIds.Contains(a.Id))
            .Include(a => a.Options)
            .ToDictionaryAsync(a => a.Id, ct);
        string Display(ProductAttributeValue v) => v.Text ?? attributes[v.AttributeId].Options.Single(o => o.Id == v.OptionId).Value;
        string Key(ProductAttributeValue v) => v.Text ?? attributes[v.AttributeId].Options.Single(o => o.Id == v.OptionId).Slug;

        var purchasable = product.Status == ProductStatus.Published;
        var variants = product.Variants.Where(v => v.IsActive).OrderBy(v => v.SortOrder).ThenBy(v => v.Id).ToList();
        var variantIds = variants.Select(v => v.Id).ToHashSet();
        var variantValues = product.AttributeValues.Where(v => v.VariantId is { } id && variantIds.Contains(id)).ToList();

        var variantDtos = variants.Select(v => new VariantDto(
                v.Id, v.Sku, v.Price, v.CompareAtPrice, purchasable && v.Stock > 0,
                variantValues.Where(x => x.VariantId == v.Id)
                    .ToDictionary(x => attributes[x.AttributeId].Code, Key)))
            .ToList();

        // Selectors: option attributes that vary per variant, with only the options some active variant has.
        var axes = variantValues.Where(v => v.OptionId is not null)
            .GroupBy(v => v.AttributeId)
            .Select(g => attributes[g.Key])
            .OrderBy(a => a.SortOrder)
            .Select(a => new VariantAxisDto(a.Code, a.Name, a.Unit, a.Options
                .Where(o => variantValues.Any(v => v.OptionId == o.Id))
                .OrderBy(o => o.SortOrder)
                .Select(o => new AxisOptionDto(o.Slug, o.Value))
                .ToList()))
            .ToList();

        var specs = product.AttributeValues.Where(v => v.VariantId is null)
            .OrderBy(v => attributes[v.AttributeId].SortOrder)
            .Select(v => new SpecDto(attributes[v.AttributeId].Code, attributes[v.AttributeId].Name, Display(v), attributes[v.AttributeId].Unit))
            .ToList();

        var images = product.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id)
            .Select(i => new ImageDto(media.GetUrl(i.Path), i.Alt))
            .ToList();

        return new ProductDetailDto(
            product.Slug, product.Name, routes.PathOf(RouteTargetTypes.Product, product.Id, product.Slug), product.Description, product.Status.ToString().ToLowerInvariant(),
            brand, breadcrumb, images, axes, variantDtos, specs, product.UpdatedAtUtc, product.ViewCount);
    }

    public async Task<Result<ProductViewCountDto>> RecordProductViewAsync(string slug, CancellationToken ct)
    {
        var updated = await db.Products
            .Where(p => p.Slug == slug && p.Status != ProductStatus.Draft)
            .ExecuteUpdateAsync(setters => setters.SetProperty(p => p.ViewCount, p => p.ViewCount + 1), ct);
        if (updated == 0)
        {
            return ProductNotFound;
        }

        var viewCount = await db.Products.AsNoTracking()
            .Where(p => p.Slug == slug && p.Status != ProductStatus.Draft)
            .Select(p => p.ViewCount)
            .SingleOrDefaultAsync(ct);
        return new ProductViewCountDto(viewCount);
    }

    public async Task<CatalogSitemapDto> GetSitemapAsync(CancellationToken ct)
    {
        var categorySeoDates = await db.SeoMetas.AsNoTracking().Where(m => m.TargetType == RouteTargetTypes.Category)
            .ToDictionaryAsync(m => m.TargetId, m => (DateTime?)m.UpdatedAtUtc, ct);
        var currentPaths = db.RoutePaths.AsNoTracking().Where(r => r.IsCurrent && !r.IsGone);
        var categoryPathDates = await currentPaths.Where(r => r.TargetType == RouteTargetTypes.Category)
            .ToDictionaryAsync(r => r.TargetId, r => (DateTime?)r.UpdatedAtUtc, ct);
        var storeInfoDate = await db.SettingsAuditLogs
            .Where(a => a.Field == "shippingFlatFee" || a.Field == "freeShippingThreshold" || a.Field == "shippingRules" || a.Field == "workingHours")
            .MaxAsync(a => (DateTime?)a.AtUtc, ct);
        var products = await db.Products.AsNoTracking()
            .Where(p => p.Status == ProductStatus.Published)
            .OrderBy(p => p.Id)
            .Select(p => new
            {
                p.Id, p.Slug, p.Name, p.UpdatedAtUtc, p.CategoryId,
                IsListed = p.Variants.Any(v => v.IsActive),
                Availability = p.Variants.Where(v => v.IsActive).Max(v => v.AvailabilityChangedAtUtc),
                Seo = db.SeoMetas.Where(m => m.TargetType == RouteTargetTypes.Product && m.TargetId == p.Id).Max(m => (DateTime?)m.UpdatedAtUtc),
                Path = currentPaths.Where(r => r.TargetType == RouteTargetTypes.Product && r.TargetId == p.Id).Max(r => (DateTime?)r.UpdatedAtUtc),
                Reviews = db.ProductReviews.Where(r => r.ProductId == p.Id
                    && db.ReviewModerationLogs.Any(l => l.ReviewId == r.Id && l.Action == AdminReviewService.ApprovedAction))
                    .Max(r => r.ModeratedAtUtc),
                Images = p.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i => new { i.Path, i.Alt }),
            })
            .ToListAsync(ct);
        var visibleCategories = await VisibleCategoriesAsync(ct);
        var listingDates = products.Where(p => p.IsListed).GroupBy(p => p.CategoryId)
            .ToDictionary(g => g.Key, g => g.Max(p => new[] { (DateTime?)p.UpdatedAtUtc, p.Availability, p.Path }.Max()));
        var childrenByParent = visibleCategories.Where(c => c.ParentId.HasValue).ToLookup(c => c.ParentId!.Value);
        var categories = new List<SitemapEntryDto>();
        foreach (var category in visibleCategories)
        {
            var children = childrenByParent[category.Id];
            if (!listingDates.ContainsKey(category.Id) && !children.Any(child => listingDates.ContainsKey(child.Id))) continue;

            var childChanges = children.Select(child =>
                new[] { child.UpdatedAtUtc, categoryPathDates.GetValueOrDefault(child.Id), listingDates.GetValueOrDefault(child.Id) }.Max());
            var lastmod = childChanges.Concat(new[]
            {
                category.UpdatedAtUtc, categorySeoDates.GetValueOrDefault(category.Id),
                categoryPathDates.GetValueOrDefault(category.Id), listingDates.GetValueOrDefault(category.Id),
            }).Max();
            categories.Add(new SitemapEntryDto(category.Slug, CategoryPath(category), lastmod));
        }

        return new CatalogSitemapDto(
            categories,
            products.Select(p => new SitemapProductEntryDto(
                p.Slug, routes.PathOf(RouteTargetTypes.Product, p.Id, p.Slug),
                new[] { p.UpdatedAtUtc, p.Availability, p.Seo, p.Path, p.Reviews, storeInfoDate }.Max(),
                p.Images.Select(i => new SitemapImageDto(media.GetUrl(i.Path), string.IsNullOrWhiteSpace(i.Alt) ? p.Name : i.Alt)).ToList())).ToList());
    }

    // ---- listing internals ----

    private enum Facet
    {
        Brand,
        Price,
        Attribute,
    }

    private sealed class ListFilter
    {
        public List<int>? CategoryIds { get; init; }
        public string[] Tokens { get; init; } = [];

        /// <summary>Set by the typo-tolerant fallback: only these products match, and the typed words are not looked for.</summary>
        public List<int>? FuzzyIds { get; init; }

        public ListFilter WithFuzzy(List<int> ids) => new()
        {
            CategoryIds = CategoryIds, Tokens = [], FuzzyIds = ids, InStock = InStock, Discounted = Discounted, MinPrice = MinPrice,
            MaxPrice = MaxPrice, BrandIds = BrandIds, Attributes = Attributes,
        };
        public bool InStock { get; init; }
        public bool Discounted { get; init; }
        public long? MinPrice { get; init; }
        public long? MaxPrice { get; init; }
        public List<int>? BrandIds { get; init; }
        public Dictionary<int, List<int?>> Attributes { get; init; } = [];
    }

    /// <summary>
    /// Listed products matching the filter. <paramref name="except"/> leaves one facet's own selection out, so its
    /// counts show what each option would give (OR within a facet, AND across facets).
    /// </summary>
    private IQueryable<Product> Apply(ListFilter filter, Facet? except, int? exceptAttributeId = null)
    {
        var query = db.Products.AsNoTracking()
            .Where(p => p.Status == ProductStatus.Published && p.Variants.Any(v => v.IsActive));

        if (filter.CategoryIds is { } categoryIds)
        {
            query = query.Where(p => categoryIds.Contains(p.CategoryId));
        }

        foreach (var token in filter.Tokens)
        {
            query = query.Where(p => p.SearchKey.Contains(token) || (p.SearchKeywords != null && p.SearchKeywords.Contains(token)));
        }

        if (filter.FuzzyIds is { } fuzzyIds)
        {
            query = query.Where(p => fuzzyIds.Contains(p.Id));
        }

        if (filter.InStock)
        {
            query = query.Where(p => p.Variants.Any(v => v.IsActive && v.Stock > 0));
        }

        if (filter.Discounted)
        {
            query = query.Where(p => p.Variants.Any(v => v.IsActive && v.CompareAtPrice != null && v.CompareAtPrice > v.Price));
        }

        if (except != Facet.Brand && filter.BrandIds is { } brandIds)
        {
            query = query.Where(p => p.BrandId != null && brandIds.Contains(p.BrandId.Value));
        }

        if (except != Facet.Price && filter.MinPrice is { } min)
        {
            query = query.Where(p => p.Variants.Where(v => v.IsActive).Min(v => (long?)v.Price) >= min);
        }

        if (except != Facet.Price && filter.MaxPrice is { } max)
        {
            query = query.Where(p => p.Variants.Where(v => v.IsActive).Min(v => (long?)v.Price) <= max);
        }

        foreach (var (attributeId, optionIds) in filter.Attributes)
        {
            if (except == Facet.Attribute && attributeId == exceptAttributeId)
            {
                continue;
            }

            // Matches when the product (spec) or one of its active variants has one of the options.
            query = query.Where(p => p.AttributeValues.Any(v =>
                v.AttributeId == attributeId && optionIds.Contains(v.OptionId) && (v.VariantId == null || v.Variant!.IsActive)));
        }

        return query;
    }

    /// <summary>Most units sold first (cancelled orders do not count), then most viewed. Sales are totalled once and joined, not once per product.</summary>
    private IQueryable<Product> ByUnitsSold(IQueryable<Product> products)
    {
        var sales = db.Orders.Where(o => o.Status != OrderStatus.Cancelled).SelectMany(o => o.Items)
            .Join(db.ProductVariants, i => i.VariantId, v => v.Id, (i, v) => new { v.ProductId, i.Quantity })
            .GroupBy(x => x.ProductId)
            .Select(g => new { ProductId = g.Key, Units = g.Sum(x => (long)x.Quantity) });
        return from p in products
               join s in sales on p.Id equals s.ProductId into sold
               from s in sold.DefaultIfEmpty()
               orderby (long?)s.Units ?? 0 descending, p.ViewCount descending, p.Id descending
               select p;
    }

    private async Task<List<AttributeFacetDto>> AttributeFacetsAsync(
        ListFilter filter, List<AttributeDefinition> attributes, CancellationToken ct)
    {
        var counts = new Dictionary<int, int>();
        var unselected = attributes.Select(a => a.Id).Where(id => !filter.Attributes.ContainsKey(id)).ToList();
        IQueryable<ProductAttributeValue>? valueQuery = null;
        if (unselected.Count > 0)
        {
            valueQuery = OptionValues(Apply(filter, except: null), unselected);
        }

        foreach (var attributeId in filter.Attributes.Keys)
        {
            var selectedValues = OptionValues(Apply(filter, Facet.Attribute, attributeId), [attributeId]);
            valueQuery = valueQuery is null ? selectedValues : valueQuery.Concat(selectedValues);
        }

        if (valueQuery is not null)
        {
            var rows = await valueQuery
                .GroupBy(v => v.OptionId!.Value)
                .Select(g => new AttributeOptionCount(g.Key, g.Select(v => v.ProductId).Distinct().Count()))
                .ToListAsync(ct);
            foreach (var row in rows)
            {
                counts[row.OptionId] = row.Count;
            }
        }

        return attributes
            .Select(a => new AttributeFacetDto(a.Code, a.Name, a.Unit, a.Options
                .Where(o => counts.ContainsKey(o.Id))
                .OrderBy(o => o.SortOrder)
                .Select(o => new FacetOptionDto(o.Slug, o.Value, counts[o.Id]))
                .ToList()))
            .Where(f => f.Options.Count > 0)
            .ToList();
    }

    private IQueryable<ProductAttributeValue> OptionValues(IQueryable<Product> products, List<int> attributeIds)
    {
        var productIds = products.Select(p => p.Id);
        return db.ProductAttributeValues.AsNoTracking()
            .Where(v => v.OptionId != null && attributeIds.Contains(v.AttributeId)
                && (v.VariantId == null || v.Variant!.IsActive)
                && productIds.Contains(v.ProductId));
    }

    private async Task<PriceRangeDto?> PriceRangeAsync(ListFilter filter, CancellationToken ct)
    {
        var range = await Apply(filter, Facet.Price)
            .Select(MinPrice)
            .GroupBy(_ => 1)
            .Select(g => new { Min = g.Min(price => price), Max = g.Max(price => price) })
            .SingleOrDefaultAsync(ct);
        return range?.Min is { } min && range.Max is { } max ? new PriceRangeDto(min, max) : null;
    }

    private sealed record AttributeOptionCount(int OptionId, int Count);

    private async Task<List<Category>> VisibleCategoriesAsync(CancellationToken ct)
    {
        // Small table: load it and resolve the two-level tree in memory. A child of an inactive root is hidden too.
        var active = await db.Categories.AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
            .ToListAsync(ct);
        var activeIds = active.Select(c => c.Id).ToHashSet();
        return active.Where(c => c.ParentId is null || activeIds.Contains(c.ParentId.Value)).ToList();
    }

    private string CategoryPath(Category category) => routes.PathOf(RouteTargetTypes.Category, category.Id, category.Slug);

    private List<CategoryLinkDto> ChildrenOf(List<Category> categories, int parentId) =>
        categories.Where(c => c.ParentId == parentId).Select(c => new CategoryLinkDto(c.Slug, c.Name, CategoryPath(c))).ToList();
}
