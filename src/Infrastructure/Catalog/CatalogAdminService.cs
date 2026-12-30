using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Shop.Application.Catalog;
using Shop.Application.Common;
using Shop.Application.Routing;
using Shop.Application.Translations;
using Shop.Domain.Catalog;
using Shop.Domain.Common;
using Shop.Domain.Inventory;
using Shop.Domain.Routing;
using Shop.Domain.Site;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Catalog;

internal sealed class CatalogAdminService(
    ShopDbContext db, IMediaStorage media, IOptions<MediaOptions> mediaOptions, ICurrentUser currentUser, TimeProvider clock,
    IRouteService routes) : ICatalogAdminService
{
    public const int AdminPageSize = 50;

    private static readonly Error SlugTaken = Error.Conflict("slug_taken", "api.error.slug-taken");
    private static readonly Error SkuTaken = Error.Conflict("sku_taken", "api.error.sku-taken");

    // ---- categories ----

    public async Task<IReadOnlyList<AdminCategoryDto>> GetCategoriesAsync(CancellationToken ct) =>
        (await db.Categories.AsNoTracking().Include(c => c.CoverMedia)
            .OrderBy(c => c.ParentId ?? c.Id).ThenBy(c => c.ParentId != null).ThenBy(c => c.SortOrder).ThenBy(c => c.Name)
            .ToListAsync(ct)).Select(ToDto).ToList();

    public async Task<Result<AdminCategoryDto>> CreateCategoryAsync(CategoryRequest request, CancellationToken ct)
    {
        if (request.Slug is null)
        {
            return Invalid("slug", "Required.");
        }

        if (await ValidateParentAsync(null, request.ParentId, ct) is { } parentError)
        {
            return parentError;
        }

        if (await db.Categories.AnyAsync(c => c.Slug == request.Slug, ct))
        {
            return SlugTaken;
        }

        if (await routes.CheckAvailableForNewAsync(RouteTargetTypes.Category, request.Slug, request.Path, ct) is { IsSuccess: false } pathError)
        {
            return pathError.Error!;
        }

        var category = Category.Create(request.Name, request.Slug, request.ParentId, request.Description, request.SortOrder, request.IsActive);
        if (await ApplyCategoryCoverAsync(category, request.Cover, ct) is { } coverError)
        {
            return coverError;
        }
        if (await ApplyCategoryFiltersAsync(category, request.Filters, ct) is { } filtersError) return filtersError;
        category.Touch(clock.GetUtcNow().UtcDateTime);
        db.Categories.Add(category);
        return await SaveNewAsync(RouteTargetTypes.Category, () => category.Id, category.Slug, request.Path, () => ToDto(category), [("UX_Categories_Slug", SlugTaken)], ct);
    }

    public async Task<Result<AdminCategoryDto>> UpdateCategoryAsync(int id, CategoryRequest request, CancellationToken ct)
    {
        var category = await db.Categories.Include(c => c.CoverMedia).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (category is null)
        {
            return NotFound("category");
        }

        if (await ValidateParentAsync(id, request.ParentId, ct) is { } parentError)
        {
            return parentError;
        }

        if (await ApplyCategoryCoverAsync(category, request.Cover, ct) is { } coverError)
        {
            return coverError;
        }
        if (await ApplyCategoryFiltersAsync(category, request.Filters, ct) is { } filtersError) return filtersError;

        var previousParent = category.ParentId;
        var wasActive = category.IsActive;
        var now = clock.GetUtcNow().UtcDateTime;
        category.Update(request.Name, request.ParentId, request.Description, request.SortOrder, request.IsActive);
        if (db.Entry(category).State == EntityState.Modified)
        {
            category.Touch(now);
        }
        if (wasActive && previousParent is { } parent && (!request.IsActive || previousParent != request.ParentId))
        {
            await CatalogListingChanges.TouchCategoriesAsync(db, [parent], now, ct);
        }
        await db.SaveChangesAsync(ct);
        return ToDto(category);
    }

    private async Task<Error?> ApplyCategoryFiltersAsync(Category category, CategoryFiltersRequest? request, CancellationToken ct)
    {
        if (request is null) return null;
        if (request.Codes is null)
        {
            category.SetFilterCodes(null);
            return null;
        }
        var codes = request.Codes.Distinct().ToArray();
        if (codes.Length > 30 || codes.Any(code => !AttributeDefinition.IsValidCode(code)))
            return Invalid("filterCodes", "api.validation.category-filters");
        var known = await db.Attributes.Where(a => a.Type == AttributeType.Option && codes.Contains(a.Code)).Select(a => a.Code).ToListAsync(ct);
        if (known.Count != codes.Length) return Invalid("filterCodes", "api.validation.category-filters");
        category.SetFilterCodes(string.Join(',', codes));
        return null;
    }

    private async Task<Error?> ApplyCategoryCoverAsync(Category category, CategoryCoverRequest? request, CancellationToken ct)
    {
        if (request is null || request.MediaId == category.CoverMediaId)
        {
            return null;
        }

        SiteMedia? cover = null;
        if (request.MediaId is { } id)
        {
            cover = await db.SiteMedia.SingleOrDefaultAsync(m => m.Id == id && m.Purpose == "banner", ct);
            if (cover is null) return Invalid("coverMediaId", "api.validation.category-cover");
        }
        category.SetCover(cover);
        return null;
    }

    public async Task<Result> DeleteCategoryAsync(int id, CancellationToken ct)
    {
        var category = await db.Categories.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (category is null)
        {
            return Result.Failure(NotFound("category"));
        }

        if (await db.Categories.AnyAsync(c => c.ParentId == id, ct) || await db.Products.AnyAsync(p => p.CategoryId == id, ct))
        {
            return Result.Failure(Error.Conflict("category_not_empty", "api.error.category-not-empty"));
        }

        // Hard delete: its addresses answer 410 from now on, in the same transaction.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        if (category.IsActive && category.ParentId is { } parent)
        {
            await CatalogListingChanges.TouchCategoriesAsync(db, [parent], clock.GetUtcNow().UtcDateTime, ct);
        }
        db.Categories.Remove(category);
        await db.SaveChangesAsync(ct);
        await routes.MarkGoneAsync(RouteTargetTypes.Category, id, ct);
        await tx.CommitAsync(ct);
        await routes.CompleteAsync(ct);
        return Result.Success();
    }

    /// <summary>Two levels at most: the parent must be a root, and a category with children can't get a parent.</summary>
    private async Task<Error?> ValidateParentAsync(int? categoryId, int? parentId, CancellationToken ct)
    {
        if (parentId is null)
        {
            return null;
        }

        if (parentId == categoryId)
        {
            return Invalid("parentId", "api.validation.category-own-parent");
        }

        var parent = await db.Categories.AsNoTracking().SingleOrDefaultAsync(c => c.Id == parentId, ct);
        if (parent is null)
        {
            return Invalid("parentId", "api.validation.category-parent-missing");
        }

        if (parent.ParentId is not null)
        {
            return Invalid("parentId", "api.validation.category-depth");
        }

        if (categoryId is not null && await db.Categories.AnyAsync(c => c.ParentId == categoryId, ct))
        {
            return Invalid("parentId", "api.validation.category-has-children");
        }

        return null;
    }

    // ---- brands ----

    public async Task<IReadOnlyList<AdminBrandDto>> GetBrandsAsync(CancellationToken ct) =>
        await db.Brands.AsNoTracking().OrderBy(b => b.Name).Select(b => ToDto(b)).ToListAsync(ct);

    public async Task<Result<AdminBrandDto>> CreateBrandAsync(BrandRequest request, CancellationToken ct)
    {
        if (request.Slug is null)
        {
            return Invalid("slug", "Required.");
        }

        var name = PersianText.Normalize(request.Name);
        if (await db.Brands.AnyAsync(b => b.Slug == request.Slug, ct))
        {
            return SlugTaken;
        }

        if (await db.Brands.AnyAsync(b => b.Name == name, ct))
        {
            return BrandNameTaken;
        }

        var brand = Brand.Create(request.Name, request.Slug, request.IsActive);
        db.Brands.Add(brand);
        return await SaveAsync(() => ToDto(brand), [("UX_Brands_Slug", SlugTaken), ("UX_Brands_Name", BrandNameTaken)], ct);
    }

    public async Task<Result<AdminBrandDto>> UpdateBrandAsync(int id, BrandRequest request, CancellationToken ct)
    {
        var brand = await db.Brands.SingleOrDefaultAsync(b => b.Id == id, ct);
        if (brand is null)
        {
            return NotFound("brand");
        }

        var name = PersianText.Normalize(request.Name);
        if (await db.Brands.AnyAsync(b => b.Id != id && b.Name == name, ct))
        {
            return BrandNameTaken;
        }

        var renamed = brand.Name != name;
        brand.Update(request.Name, request.IsActive);
        if (renamed)
        {
            // The brand name is part of each product's search key.
            var now = clock.GetUtcNow().UtcDateTime;
            foreach (var product in await db.Products.Where(p => p.BrandId == id).ToListAsync(ct))
            {
                product.RefreshSearchKey(brand.Name);
                product.Touch(now);
            }
        }

        return await SaveAsync(() => ToDto(brand), ("UX_Brands_Name", BrandNameTaken), ct);
    }

    public async Task<Result> DeleteBrandAsync(int id, CancellationToken ct)
    {
        var brand = await db.Brands.SingleOrDefaultAsync(b => b.Id == id, ct);
        if (brand is null)
        {
            return Result.Failure(NotFound("brand"));
        }

        if (await db.Products.AnyAsync(p => p.BrandId == id, ct))
        {
            return Result.Failure(Error.Conflict("brand_in_use", "api.error.brand-in-use"));
        }

        db.Brands.Remove(brand);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private static Error BrandNameTaken => Error.Conflict("name_taken", "api.error.brand-name-taken");

    // ---- attributes ----

    public async Task<IReadOnlyList<AdminAttributeDto>> GetAttributesAsync(CancellationToken ct) =>
        (await db.Attributes.AsNoTracking().Include(a => a.Options).OrderBy(a => a.SortOrder).ToListAsync(ct))
            .Select(AttributeDto)
            .ToList();

    private static AdminAttributeDto AttributeDto(AttributeDefinition a) => new(a.Id, a.Code, a.Name, a.Unit, a.Type, a.IsFilterable,
        a.Options.OrderBy(o => o.SortOrder).Select(ToDto).ToList(), a.SortOrder);

    public async Task<Result<AdminAttributeDto>> CreateAttributeAsync(CreateAttributeRequest request, CancellationToken ct)
    {
        var attribute = AttributeDefinition.Create(request.Code, request.Name, null, AttributeType.Option, request.IsFilterable, request.SortOrder);
        db.Attributes.Add(attribute);
        return await SaveAsync(() => AttributeDto(attribute), ("UX_Attributes_Code", SlugTaken), ct);
    }

    public async Task<Result<AdminAttributeDto>> UpdateAttributeAsync(int id, UpdateAttributeRequest request, CancellationToken ct)
    {
        var attribute = await db.Attributes.Include(a => a.Options).SingleOrDefaultAsync(a => a.Id == id, ct);
        if (attribute is null) return NotFound("attribute");
        if (request.IsFilterable && attribute.Type != AttributeType.Option)
            return Invalid("isFilterable", "api.validation.attribute-options-only");
        attribute.SetDisplay(request.Name, request.IsFilterable, request.SortOrder);
        await db.SaveChangesAsync(ct);
        return AttributeDto(attribute);
    }

    public async Task<Result<AdminAttributeOptionDto>> AddAttributeOptionAsync(int attributeId, AttributeOptionRequest request, CancellationToken ct)
    {
        var attribute = await db.Attributes.Include(a => a.Options).SingleOrDefaultAsync(a => a.Id == attributeId, ct);
        if (attribute is null)
        {
            return NotFound("attribute");
        }

        if (attribute.Type != AttributeType.Option)
        {
            return Invalid("attributeId", "api.validation.attribute-options-only");
        }

        var taken = Error.Conflict("option_slug_taken", "api.error.option-slug-taken");
        if (attribute.Options.Any(o => o.Slug == request.Slug))
        {
            return taken;
        }

        var option = AttributeOption.Create(request.Value, request.Slug, request.SortOrder);
        attribute.Options.Add(option);
        return await SaveAsync(() => ToDto(option), ("UX_AttributeOptions_AttributeId_Slug", taken), ct);
    }

    // ---- products ----

    public async Task<PagedList<AdminLowStockVariantDto>> GetLowStockVariantsAsync(int page, CancellationToken ct)
    {
        var query = db.LowStockVariants();
        page = Math.Clamp(page, 1, int.MaxValue / AdminPageSize);
        var total = await query.CountAsync(ct);
        var items = await query.OrderBy(v => v.Stock).ThenBy(v => v.ProductName).ThenBy(v => v.VariantId)
            .Skip((page - 1) * AdminPageSize).Take(AdminPageSize).ToListAsync(ct);
        return new(items, page, AdminPageSize, total);
    }

    public async Task<PagedList<AdminProductListItemDto>> GetProductsAsync(string? q, ProductStatus? status, int page, CancellationToken ct)
    {
        var query = db.Products.AsNoTracking();
        // A SKU is plain ASCII, so it is matched against the raw token as typed (SearchKey/Slug have already dropped
        // Persian punctuation, which never appears in a SKU anyway).
        foreach (var token in PersianText.SearchKey(q).Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            query = query.Where(p => p.SearchKey.Contains(token) || (p.SearchKeywords != null && p.SearchKeywords.Contains(token)) || p.Slug.Contains(token) || p.Variants.Any(v => v.Sku.Contains(token)));
        }

        if (status is not null)
        {
            query = query.Where(p => p.Status == status);
        }

        page = Math.Max(page, 1);
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(p => p.UpdatedAtUtc).ThenByDescending(p => p.Id)
            .Skip((page - 1) * AdminPageSize).Take(AdminPageSize)
            .Select(p => new AdminProductListItemDto(
                p.Id, p.Slug, p.Name, p.Status,
                db.Categories.Where(c => c.Id == p.CategoryId).Select(c => c.Name).First(),
                db.Brands.Where(b => b.Id == p.BrandId).Select(b => b.Name).FirstOrDefault(),
                p.Variants.Count,
                p.Variants.Where(v => v.IsActive).Min(v => (long?)v.Price),
                p.Variants.Sum(v => v.Stock),
                p.ViewCount,
                p.UpdatedAtUtc))
            .ToListAsync(ct);
        return new PagedList<AdminProductListItemDto>(items, page, AdminPageSize, total);
    }

    public async Task<Result<AdminProductDto>> GetProductAsync(int id, CancellationToken ct)
    {
        var product = await LoadProductAsync(id, tracking: false, ct);
        return product is null ? NotFound("product") : ToDto(product);
    }

    public async Task<Result<AdminProductDto>> CreateProductAsync(ProductRequest request, CancellationToken ct)
    {
        if (request.Slug is null)
        {
            return Invalid("slug", "Required.");
        }

        if (request.Variants is not { Count: > 0 } variants)
        {
            return Invalid("variants", "api.validation.variants-required");
        }

        var skus = variants.Select(v => v.Sku).ToList();
        if (skus.Distinct(StringComparer.OrdinalIgnoreCase).Count() != skus.Count)
        {
            return Invalid("variants", "api.validation.variants-sku-unique");
        }

        var references = await ValidateReferencesAsync(request, ct);
        if (references.Error is { } error)
        {
            return error;
        }

        if (await db.Products.AnyAsync(p => p.Slug == request.Slug, ct))
        {
            return SlugTaken;
        }

        if (await db.ProductVariants.AnyAsync(v => skus.Contains(v.Sku), ct))
        {
            return SkuTaken;
        }

        if (await routes.CheckAvailableForNewAsync(RouteTargetTypes.Product, request.Slug, request.Path, ct) is { IsSuccess: false } pathError)
        {
            return pathError.Error!;
        }

        var product = Product.Create(request.CategoryId, request.BrandId, references.BrandName, request.Name, request.Slug,
            request.Description, request.Status, clock.GetUtcNow().UtcDateTime);
        if (request.SearchKeywords is not null)
        {
            product.SetSearchKeywords(request.SearchKeywords, clock.GetUtcNow().UtcDateTime);
        }
        product.Variants.AddRange(variants.Select(v =>
        {
            var variant = ProductVariant.Create(v.Sku, v.Price, v.CompareAtPrice, v.Stock, v.IsActive, v.SortOrder);
            variant.SetCostPrice(v.CostPrice);
            variant.SetLowStockThreshold(v.LowStockThreshold);
            return variant;
        }));
        db.Products.Add(product);
        return await SaveNewAsync(RouteTargetTypes.Product, () => product.Id, product.Slug, request.Path, () => ToDto(product),
            [("UX_Products_Slug", SlugTaken), ("UX_ProductVariants_Sku", SkuTaken)], ct);
    }

    public async Task<Result<AdminProductDto>> UpdateProductAsync(int id, ProductRequest request, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.LockAsync($"product-edit:{id}", ct);
        var product = await LoadProductAsync(id, tracking: true, ct);
        if (product is null)
        {
            return NotFound("product");
        }

        if (request.DetailsVersion is not null && request.DetailsVersion != DetailsVersion(product))
        {
            return ConcurrentUpdate;
        }

        var references = await ValidateReferencesAsync(request, ct);
        if (references.Error is { } error)
        {
            return error;
        }

        var now = clock.GetUtcNow().UtcDateTime;
        if (product.Status == ProductStatus.Published && product.Variants.Any(v => v.IsActive) &&
            (product.CategoryId != request.CategoryId || request.Status != ProductStatus.Published))
        {
            await CatalogListingChanges.TouchCategoriesAsync(db, [product.CategoryId], now, ct);
        }
        product.Update(request.CategoryId, request.BrandId, references.BrandName, request.Name, request.Description, request.Status, now);
        if (request.SearchKeywords is not null)
        {
            product.SetSearchKeywords(request.SearchKeywords, clock.GetUtcNow().UtcDateTime);
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return ToDto(product);
    }

    public async Task<Result<ProductBatchUpdateResult>> UpdateProductsAsync(ProductBatchUpdateRequest request, CancellationToken ct)
    {
        if (request.Products.Count is 0 or > ProductBatchUpdateRequest.MaxItems)
        {
            return Invalid("products", "api.validation.batch-size");
        }

        var ids = request.Products.Select(p => p.Id).ToArray();
        if (ids.Distinct().Count() != ids.Length)
        {
            return Invalid("products", "api.validation.ids-unique");
        }

        var products = await db.Products.Include(p => p.Variants).Where(p => ids.Contains(p.Id)).ToListAsync(ct);
        if (products.Count != ids.Length)
        {
            return NotFound("product");
        }

        var categoryIds = request.Products.Select(p => p.CategoryId).Distinct().ToArray();
        if (await db.Categories.CountAsync(c => categoryIds.Contains(c.Id), ct) != categoryIds.Length)
        {
            return Invalid("products.categoryId", "api.validation.product-category-missing");
        }

        var brandIds = request.Products.Where(p => p.BrandId.HasValue).Select(p => p.BrandId!.Value).Distinct().ToArray();
        var brandNames = await db.Brands.AsNoTracking()
            .Where(b => brandIds.Contains(b.Id))
            .ToDictionaryAsync(b => b.Id, b => b.Name, ct);
        if (brandNames.Count != brandIds.Length)
        {
            return Invalid("products.brandId", "api.validation.product-brand-missing");
        }

        var byId = products.ToDictionary(p => p.Id);
        var now = clock.GetUtcNow().UtcDateTime;
        var removedFrom = new HashSet<int>();
        foreach (var update in request.Products)
        {
            var product = byId[update.Id];
            if (product.Status == ProductStatus.Published && product.Variants.Any(v => v.IsActive) &&
                (product.CategoryId != update.CategoryId || update.Status != ProductStatus.Published))
            {
                removedFrom.Add(product.CategoryId);
            }
            product.Update(update.CategoryId, update.BrandId,
                update.BrandId is { } brandId ? brandNames[brandId] : null,
                update.Name, update.Description, update.Status, now);
        }

        await CatalogListingChanges.TouchCategoriesAsync(db, removedFrom, now, ct);
        await db.SaveChangesAsync(ct);
        return new ProductBatchUpdateResult(products.Count);
    }

    public async Task<Result<ProductBatchUpdateResult>> SetProductStatusAsync(ProductStatusUpdateRequest request, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // The same lock as the product form, so neither overwrites the other; in id order, so two bulk changes cannot deadlock.
        foreach (var id in request.Ids.Order())
        {
            await db.LockAsync($"product-edit:{id}", ct);
        }

        var products = await db.Products.Include(p => p.Variants).Where(p => request.Ids.Contains(p.Id)).ToListAsync(ct);
        if (products.Count != request.Ids.Count)
        {
            return NotFound("product");
        }

        var now = clock.GetUtcNow().UtcDateTime;
        var removedFrom = products
            .Where(p => p.Status == ProductStatus.Published && request.Status != ProductStatus.Published && p.Variants.Any(v => v.IsActive))
            .Select(p => p.CategoryId).ToHashSet();
        var changed = products.Count(p => p.SetStatus(request.Status, now));
        await CatalogListingChanges.TouchCategoriesAsync(db, removedFrom, now, ct);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new ProductBatchUpdateResult(changed);
    }

    public async Task<Result<AdminVariantDto>> AddVariantAsync(int productId, VariantRequest request, CancellationToken ct)
    {
        var product = await db.Products.SingleOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null)
        {
            return NotFound("product");
        }

        if (await db.ProductVariants.AnyAsync(v => v.Sku == request.Sku, ct))
        {
            return SkuTaken;
        }

        var variant = ProductVariant.Create(request.Sku, request.Price, request.CompareAtPrice, request.Stock, request.IsActive, request.SortOrder);
        variant.SetCostPrice(request.CostPrice);
        variant.SetLowStockThreshold(request.LowStockThreshold);
        product.Variants.Add(variant);
        product.Touch(clock.GetUtcNow().UtcDateTime);
        return await SaveAsync(() => ToDto(variant), ("UX_ProductVariants_Sku", SkuTaken), ct);
    }

    public async Task<Result<AdminVariantDto>> UpdateVariantAsync(int variantId, UpdateVariantRequest request, CancellationToken ct)
    {
        var variant = await db.ProductVariants.SingleOrDefaultAsync(v => v.Id == variantId, ct);
        if (variant is null)
        {
            return NotFound("variant");
        }

        if (await db.ProductVariants.AnyAsync(v => v.Id != variantId && v.Sku == request.Sku, ct))
        {
            return SkuTaken;
        }

        // A sale moves the row version as well. When the admin left the stock alone and nothing else changed, keep the
        // current stock and save over the version just loaded. Otherwise compare against the version the admin read: a 409
        // (DbUpdateConcurrencyException → global handler) instead of silently overwriting the stock or another edit.
        var oldStock = variant.Stock;
        var stock = request.Stock;
        if (request.LoadedStock == request.Stock && request.DetailsVersion == DetailsVersion(variant))
        {
            stock = oldStock;
        }
        else
        {
            db.Entry(variant).Property(v => v.RowVersion).OriginalValue = request.RowVersion;
        }

        var oldOffer = (variant.IsActive, variant.Sku, variant.Price, variant.CompareAtPrice, variant.Stock > 0, variant.SortOrder);
        variant.Update(request.Sku, request.Price, request.CompareAtPrice, stock, request.IsActive, request.SortOrder);
        variant.SetCostPrice(request.CostPrice);
        if (request.LowStockThreshold is not null) variant.SetLowStockThreshold(request.LowStockThreshold);
        var now = clock.GetUtcNow().UtcDateTime;
        if (stock != oldStock)
        {
            db.StockAdjustments.Add(StockAdjustment.Create(
                variantId, currentUser.UserId, stock - oldStock, stock, null, StockAdjustment.EditSource, now));
        }

        var newOffer = (variant.IsActive, variant.Sku, variant.Price, variant.CompareAtPrice, variant.Stock > 0, variant.SortOrder);
        if ((oldOffer.IsActive || newOffer.IsActive) && oldOffer != newOffer)
        {
            await db.Products.Where(p => p.Id == variant.ProductId).ForEachAsync(p => p.Touch(now), ct);
        }
        if (oldOffer.IsActive && !newOffer.IsActive)
        {
            var removedFrom = await db.Products
                .Where(p => p.Id == variant.ProductId && p.Status == ProductStatus.Published &&
                    !p.Variants.Any(v => v.Id != variant.Id && v.IsActive))
                .Select(p => p.CategoryId).ToListAsync(ct);
            await CatalogListingChanges.TouchCategoriesAsync(db, removedFrom, now, ct);
        }
        return await SaveAsync(() => ToDto(variant), ("UX_ProductVariants_Sku", SkuTaken), ct);
    }

    public async Task<Result<AdminProductDto>> SetAttributesAsync(int productId, ProductAttributesRequest request, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.LockAsync($"product-edit:{productId}", ct);
        var product = await LoadProductAsync(productId, tracking: true, ct);
        if (product is null)
        {
            return NotFound("product");
        }

        if (request.AttributesVersion is not null && request.AttributesVersion != AttributesVersion(product))
        {
            return ConcurrentUpdate;
        }

        var attributeIds = request.Values.Select(v => v.AttributeId).Distinct().ToList();
        var attributes = await db.Attributes.AsNoTracking().Include(a => a.Options)
            .Where(a => attributeIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id, ct);
        var variantIds = product.Variants.Select(v => v.Id).ToHashSet();

        var errors = new Dictionary<string, string[]>();
        for (var i = 0; i < request.Values.Count; i++)
        {
            var value = request.Values[i];
            var message = !attributes.TryGetValue(value.AttributeId, out var attribute) ? "Attribute does not exist."
                : value.VariantId is { } variantId && !variantIds.Contains(variantId) ? "Variant does not belong to this product."
                : attribute.Type == AttributeType.Option && (value.OptionId is null || attribute.Options.All(o => o.Id != value.OptionId))
                    ? "An option of this attribute is required."
                : attribute.Type == AttributeType.Text && value.Text is null ? "Text is required for this attribute."
                : null;
            if (message is not null)
            {
                errors[$"values[{i}]"] = [message];
            }
        }

        if (request.Values.GroupBy(v => (v.AttributeId, v.VariantId)).Any(g => g.Count() > 1))
        {
            errors["values"] = ["api.validation.values-unique"];
        }
        else if (request.Values.GroupBy(v => v.AttributeId).Any(g => g.Any(v => v.VariantId is null) && g.Any(v => v.VariantId is not null)))
        {
            errors["values"] = ["api.validation.values-axis-or-spec"];
        }

        if (errors.Count > 0)
        {
            return Error.Validation(errors);
        }

        product.AttributeValues.Clear();
        product.AttributeValues.AddRange(request.Values.Select(v => v.OptionId is { } optionId
            ? ProductAttributeValue.ForOption(v.AttributeId, optionId, v.VariantId)
            : ProductAttributeValue.ForText(v.AttributeId, v.Text!, v.VariantId)));
        product.Touch(clock.GetUtcNow().UtcDateTime);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return ToDto(product);
    }

    // ---- images ----

    public async Task<Result<AdminImageDto>> AddImageAsync(int productId, ImageUpload upload, CancellationToken ct)
    {
        var product = await db.Products.Include(p => p.Images).SingleOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null)
        {
            return NotFound("product");
        }

        var maxBytes = mediaOptions.Value.MaxImageBytes;
        if (upload.Length is <= 0 || upload.Length > maxBytes)
        {
            return Invalid("file", Msg.Of("api.validation.image-size", ("maxBytes", maxBytes)));
        }

        using var buffer = new MemoryStream();
        await upload.Content.CopyToAsync(buffer, ct);
        if (buffer.Length > maxBytes)
        {
            // The declared length is the client's claim; the bytes actually read are what counts.
            return Invalid("file", Msg.Of("api.validation.image-size", ("maxBytes", maxBytes)));
        }
        // Trust the bytes, not the file name or the client's content type. Anything else (SVG, GIF, HTML, ...) is refused;
        // the stored name is a server-generated GUID with the extension of the detected format.
        var extension = DetectImageExtension(buffer.GetBuffer().AsSpan(0, (int)buffer.Length));
        if (extension is null)
        {
            return Invalid("file", "api.validation.image-type-short");
        }

        if (!string.IsNullOrWhiteSpace(upload.Alt) && PersianText.Normalize(upload.Alt).Length > ProductImage.AltMaxLength)
        {
            return Invalid("alt", $"At most {ProductImage.AltMaxLength} characters.");
        }

        buffer.Position = 0;
        // SEO file name: <product-slug>-<n>.webp instead of a random name (n = this image's 1-based position).
        var imageNumber = product.Images.Count + 1;
        var path = await media.SaveAsync(buffer, $"products/{productId}", extension, $"{product.Slug}-{imageNumber}", ct);
        var sortOrder = product.Images.Count == 0 ? 0 : product.Images.Max(i => i.SortOrder) + 1;
        var defaultAlt = imageNumber > 1 ? Translate.Resolve(Msg.Of("api.catalog.image-alt-numbered", ("name", product.Name), ("n", imageNumber))) : product.Name;
        var image = ProductImage.Create(path, string.IsNullOrWhiteSpace(upload.Alt) ? defaultAlt : upload.Alt, sortOrder);
        product.Images.Add(image);
        product.Touch(clock.GetUtcNow().UtcDateTime);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await media.DeleteAsync(path, CancellationToken.None);
            throw;
        }

        return ToDto(image);
    }

    public async Task<Result<AdminProductDto>> ReorderImagesAsync(int productId, ImageOrderRequest request, CancellationToken ct)
    {
        var product = await LoadProductAsync(productId, tracking: true, ct);
        if (product is null)
        {
            return NotFound("product");
        }

        if (!product.Images.Select(i => i.Id).ToHashSet().SetEquals(request.ImageIds) || product.Images.Count != request.ImageIds.Count)
        {
            return Invalid("imageIds", "api.validation.image-ids-once");
        }

        for (var i = 0; i < request.ImageIds.Count; i++)
        {
            product.Images.Single(image => image.Id == request.ImageIds[i]).MoveTo(i);
        }

        product.Touch(clock.GetUtcNow().UtcDateTime);
        await db.SaveChangesAsync(ct);
        return ToDto(product);
    }

    public async Task<Result> DeleteImageAsync(int imageId, CancellationToken ct)
    {
        var image = await db.ProductImages.SingleOrDefaultAsync(i => i.Id == imageId, ct);
        if (image is null)
        {
            return Result.Failure(NotFound("image"));
        }

        db.ProductImages.Remove(image);
        await db.Products.Where(p => p.Id == image.ProductId).ForEachAsync(p => p.Touch(clock.GetUtcNow().UtcDateTime), ct);
        await db.SaveChangesAsync(ct);
        await media.DeleteAsync(image.Path, ct);
        return Result.Success();
    }

    internal static string? DetectImageExtension(ReadOnlySpan<byte> bytes) => bytes switch
    {
        [0xFF, 0xD8, 0xFF, ..] => ".jpg",
        [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ..] => ".png",
        [(byte)'R', (byte)'I', (byte)'F', (byte)'F', _, _, _, _, (byte)'W', (byte)'E', (byte)'B', (byte)'P', ..] => ".webp",
        _ => null,
    };

    // ---- helpers ----

    private async Task<(Error? Error, string? BrandName)> ValidateReferencesAsync(ProductRequest request, CancellationToken ct)
    {
        if (!await db.Categories.AnyAsync(c => c.Id == request.CategoryId, ct))
        {
            return (Invalid("categoryId", "api.validation.product-category-missing"), null);
        }

        if (request.BrandId is null)
        {
            return (null, null);
        }

        var brandName = await db.Brands.Where(b => b.Id == request.BrandId).Select(b => b.Name).SingleOrDefaultAsync(ct);
        return brandName is null ? (Invalid("brandId", "api.validation.product-brand-missing"), null) : (null, brandName);
    }

    private Task<Product?> LoadProductAsync(int id, bool tracking, CancellationToken ct)
    {
        var query = db.Products.Include(p => p.Variants).Include(p => p.Images).Include(p => p.AttributeValues).AsSplitQuery();
        return (tracking ? query : query.AsNoTracking()).SingleOrDefaultAsync(p => p.Id == id, ct);
    }

    /// <summary>Saves a new entity and gives it its first route in ONE transaction: no entity without a URL, no URL without an entity.</summary>
    private async Task<Result<T>> SaveNewAsync<T>(
        string routeType, Func<int> id, string slug, string? path, Func<T> onSuccess, (string Index, Error Error)[] uniques, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var saved = await SaveAsync(onSuccess, uniques, ct);
        if (!saved.IsSuccess)
        {
            return saved;
        }

        var route = await routes.AddForNewAsync(routeType, id(), slug, path, ct);
        if (!route.IsSuccess)
        {
            return route.Error!; // the transaction is rolled back: the entity is not created either
        }

        await tx.CommitAsync(ct);
        await routes.CompleteAsync(ct);
        return saved;
    }

    private Task<Result<T>> SaveAsync<T>(Func<T> onSuccess, (string Index, Error Error) unique, CancellationToken ct) =>
        SaveAsync(onSuccess, [unique], ct);

    private async Task<Result<T>> SaveAsync<T>(Func<T> onSuccess, (string Index, Error Error)[] uniques, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return onSuccess();
        }
        catch (DbUpdateException ex) when (uniques.Any(u => DbErrors.IsUniqueViolation(ex, u.Index)))
        {
            // Lost a race with a concurrent request: the unique index decides.
            return uniques.First(u => DbErrors.IsUniqueViolation(ex, u.Index)).Error;
        }
    }

    private static Error ConcurrentUpdate => Error.Conflict("concurrent_update", "api.error.concurrent-update");

    // What each admin form was loaded with. Not a row version: views, sales and the other panels of the page change the same rows.
    private static string DetailsVersion(Product p) => Fingerprint(p.CategoryId, p.BrandId, p.Name, p.Description, p.Status, p.SearchKeywords);

    private static string DetailsVersion(ProductVariant v) =>
        Fingerprint(v.Sku, v.Price, v.CompareAtPrice, v.IsActive, v.SortOrder, v.CostPrice, v.LowStockThreshold);

    private static string AttributesVersion(Product p) => Fingerprint([.. p.AttributeValues
        .OrderBy(v => v.AttributeId).ThenBy(v => v.VariantId)
        .SelectMany(v => new object?[] { v.AttributeId, v.VariantId, v.OptionId, v.Text })]);

    private static string Fingerprint(params object?[] values) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(values)));

    private static Error Invalid(string field, string message) =>
        Error.Validation(new Dictionary<string, string[]> { [field] = [message] });

    private static Error NotFound(string what) => Error.NotFound($"{what}_not_found", "api.error.requested-item-not-found");

    private AdminCategoryDto ToDto(Category c) => new(
        c.Id, c.Slug, c.Name, c.ParentId, c.Description, c.SortOrder, c.IsActive,
        c.CoverMedia is { } image ? new AdminCategoryCoverDto(image.Id, media.GetUrl(image.Path), image.Width, image.Height) : null,
        c.FilterCodes?.Split(',', StringSplitOptions.RemoveEmptyEntries));

    private static AdminBrandDto ToDto(Brand b) => new(b.Id, b.Slug, b.Name, b.IsActive);

    private static AdminAttributeOptionDto ToDto(AttributeOption o) => new(o.Id, o.Value, o.Slug, o.SortOrder);

    private static AdminVariantDto ToDto(ProductVariant v) =>
        new(v.Id, v.Sku, v.Price, v.CompareAtPrice, v.Stock, v.IsActive, v.SortOrder, v.RowVersion, DetailsVersion(v), v.CostPrice, v.LowStockThreshold);

    private AdminImageDto ToDto(ProductImage i) => new(i.Id, media.GetUrl(i.Path), i.Alt, i.SortOrder);

    private AdminProductDto ToDto(Product p) => new(
        p.Id, p.Slug, p.Name, p.Description, p.CategoryId, p.BrandId, p.Status, p.CreatedAtUtc, p.UpdatedAtUtc,
        p.Variants.OrderBy(v => v.SortOrder).ThenBy(v => v.Id).Select(ToDto).ToList(),
        p.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(ToDto).ToList(),
        p.AttributeValues.Select(v => new AdminAttributeValueDto(v.AttributeId, v.VariantId, v.OptionId, v.Text)).ToList(),
        DetailsVersion(p), AttributesVersion(p), p.SearchKeywords);
}
