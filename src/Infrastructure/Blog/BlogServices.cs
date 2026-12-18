using Microsoft.EntityFrameworkCore;
using Shop.Application.Blog;
using Shop.Application.Common;
using Shop.Application.Catalog;
using Shop.Application.Site;
using Shop.Application.Routing;
using Shop.Domain.Blog;
using Shop.Domain.Common;
using Shop.Domain.Catalog;
using Shop.Domain.Routing;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Blog;

internal sealed class BlogService(ShopDbContext db, IRouteTable routes, IMediaStorage media) : IBlogService
{
    public async Task<BlogListDto> ListAsync(int page, CancellationToken ct, bool collectionsOnly = false)
    {
        page = Math.Max(page, 1);
        var published = db.BlogPosts.AsNoTracking().Where(p => p.IsPublished);
        if (collectionsOnly) published = published.Where(p => p.IsCollection);
        var total = await published.CountAsync(ct);
        var items = await published
            .OrderByDescending(p => p.PublishedAtUtc).ThenByDescending(p => p.Id)
            .Skip((page - 1) * BlogPaging.PageSize).Take(BlogPaging.PageSize)
            .Select(p => new { p.Id, p.Slug, p.Title, p.Excerpt, PublishedAtUtc = p.PublishedAtUtc!.Value, p.IsCollection,
                CoverPath = db.SiteMedia.Where(m => m.Id == p.CoverMediaId).Select(m => m.Path).FirstOrDefault() })
            .ToListAsync(ct);
        return new BlogListDto(
            items.Select(p => new BlogPostSummaryDto(p.Slug, routes.PathOf(RouteTargetTypes.BlogPost, p.Id, p.Slug), p.Title, p.Excerpt, p.PublishedAtUtc,
                p.CoverPath is null ? null : media.GetUrl(p.CoverPath), p.IsCollection)).ToList(), page, BlogPaging.PageSize, total, (total + BlogPaging.PageSize - 1) / BlogPaging.PageSize);
    }

    public async Task<Result<BlogPostDto>> GetAsync(string slug, CancellationToken ct)
    {
        var post = await db.BlogPosts.AsNoTracking().Where(p => p.IsPublished && p.Slug == slug)
            .SingleOrDefaultAsync(ct);
        if (post is null) return Error.NotFound("post_not_found", "api.error.post-not-found");
        var productSlugs = await db.Products.AsNoTracking().Where(p => post.RelatedProductIds.Contains(p.Id) && p.Status == ProductStatus.Published)
            .ToDictionaryAsync(p => p.Id, p => p.Slug, ct);
        var categories = await db.Categories.AsNoTracking().Where(c => post.RelatedCategoryIds.Contains(c.Id) && c.IsActive &&
            (c.ParentId == null || db.Categories.Any(parent => parent.Id == c.ParentId && parent.IsActive)))
            .ToDictionaryAsync(c => c.Id, ct);
        var coverPath = await db.SiteMedia.Where(m => m.Id == post.CoverMediaId).Select(m => m.Path).SingleOrDefaultAsync(ct);
        return new BlogPostDto(post.Slug, routes.PathOf(RouteTargetTypes.BlogPost, post.Id, post.Slug), post.Title, post.Excerpt, post.Body,
            post.PublishedAtUtc!.Value, post.UpdatedAtUtc, coverPath is null ? null : media.GetUrl(coverPath), post.IsCollection,
            post.RelatedProductIds.Where(productSlugs.ContainsKey).Select(id => productSlugs[id]).ToList(),
            post.RelatedCategoryIds.Where(categories.ContainsKey).Select(id =>
            {
                var c = categories[id];
                return new CategoryLinkDto(c.Slug, c.Name, routes.PathOf(RouteTargetTypes.Category, c.Id, c.Slug));
            }).ToList());
    }

    public async Task<IReadOnlyList<BlogSitemapEntryDto>> SitemapAsync(CancellationToken ct) =>
        (await db.BlogPosts.AsNoTracking().Where(p => p.IsPublished)
            .OrderByDescending(p => p.PublishedAtUtc).ThenByDescending(p => p.Id)
            .Select(p => new
            {
                p.Id, p.Slug, p.UpdatedAtUtc,
                CoverPath = db.SiteMedia.Where(m => m.Id == p.CoverMediaId).Select(m => m.Path).FirstOrDefault() ??
                    db.SiteMedia.Where(m => m.Id == db.SeoMetas.Where(s => s.TargetType == RouteTargetTypes.BlogPost && s.TargetId == p.Id).Select(s => s.OgMediaId).FirstOrDefault()).Select(m => m.Path).FirstOrDefault(),
                Seo = db.SeoMetas.Where(m => m.TargetType == RouteTargetTypes.BlogPost && m.TargetId == p.Id).Max(m => (DateTime?)m.UpdatedAtUtc),
                Path = db.RoutePaths.Where(r => r.TargetType == RouteTargetTypes.BlogPost && r.TargetId == p.Id && r.IsCurrent && !r.IsGone)
                    .Max(r => (DateTime?)r.UpdatedAtUtc),
            }).ToListAsync(ct))
        .Select(p => new BlogSitemapEntryDto(p.Slug, routes.PathOf(RouteTargetTypes.BlogPost, p.Id, p.Slug),
            new[] { p.UpdatedAtUtc, p.Seo ?? p.UpdatedAtUtc, p.Path ?? p.UpdatedAtUtc }.Max(),
            p.CoverPath is null ? null : media.GetUrl(p.CoverPath))).ToList();
}

internal sealed class AdminBlogService(ShopDbContext db, ICurrentUser currentUser, TimeProvider clock, IRouteService routes, IMediaStorage media, ISiteLinkTargets linkTargets) : IAdminBlogService
{
    private const string SlugIndex = "UX_BlogPosts_Slug";

    public async Task<IReadOnlyList<AdminBlogListItemDto>> ListAsync(CancellationToken ct) =>
        await (
                from p in db.BlogPosts.AsNoTracking()
                join u in db.Users.AsNoTracking() on p.UpdatedByUserId equals u.Id into users
                from u in users.DefaultIfEmpty()
                orderby p.CreatedAtUtc descending, p.Id descending
                select new AdminBlogListItemDto(p.Id, p.Slug, p.Title, p.IsPublished, p.PublishedAtUtc, p.UpdatedAtUtc, u.UserName))
            .ToListAsync(ct);

    public async Task<Result<AdminBlogPostDto>> GetAsync(int id, CancellationToken ct)
    {
        var post = await LoadAsync(id, ct);
        return post is null ? NotFound() : post;
    }

    public async Task<Result<AdminBlogPostDto>> CreateAsync(CreateBlogPostRequest request, CancellationToken ct)
    {
        var errors = BlogPost.Validate(request.Slug, request.Title, request.Excerpt, request.Body);
        if (errors.Count > 0)
        {
            return Error.Validation(errors);
        }

        if (await db.BlogPosts.AnyAsync(p => p.Slug == request.Slug, ct))
        {
            return Error.Conflict("slug_taken", "api.error.blog-slug-taken"); // the slug is reported before its URL
        }

        if (await routes.CheckAvailableForNewAsync(RouteTargetTypes.BlogPost, request.Slug, request.Path, ct) is { IsSuccess: false } pathError)
        {
            return pathError.Error!;
        }

        var now = clock.GetUtcNow().UtcDateTime;
        var post = BlogPost.Create(request.Slug, request.Title, request.Excerpt, request.Body, request.Publish, currentUser.UserId, now);
        if (request.Merchandising is { } merchandising)
        {
            if (await ValidateMerchandisingAsync(merchandising, ct) is { } error) return error;
            post.SetMerchandising(merchandising.IsCollection, merchandising.CoverMediaId, merchandising.ProductIds, merchandising.CategoryIds, now);
        }
        db.BlogPosts.Add(post);
        db.BlogAuditLogs.Add(BlogAuditLog.Create(post.Slug, BlogAuditLog.Created, currentUser.UserId, now));
        if (post.IsPublished)
        {
            db.BlogAuditLogs.Add(BlogAuditLog.Create(post.Slug, BlogAuditLog.Published, currentUser.UserId, now));
        }

        // The post and its first URL are created together or not at all.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (DbErrors.IsUniqueViolation(ex, SlugIndex))
        {
            return Error.Conflict("slug_taken", "api.error.blog-slug-taken");
        }

        var route = await routes.AddForNewAsync(RouteTargetTypes.BlogPost, post.Id, post.Slug, request.Path, ct);
        if (!route.IsSuccess)
        {
            return route.Error!;
        }

        await tx.CommitAsync(ct);
        await routes.CompleteAsync(ct);
        return (await LoadAsync(post.Id, ct))!;
    }

    public async Task<Result<AdminBlogPostDto>> UpdateAsync(int id, UpdateBlogPostRequest request, CancellationToken ct)
    {
        var errors = BlogPost.Validate(null, request.Title, request.Excerpt, request.Body);
        if (errors.Count > 0)
        {
            return Error.Validation(errors);
        }

        var post = await db.BlogPosts.SingleOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return NotFound();
        }

        // The version the editor loaded: if someone saved meanwhile, nothing is overwritten and the editor gets a 409.
        db.Entry(post).Property(p => p.RowVersion).OriginalValue = request.RowVersion;

        var contentChanged = PersianText.Normalize(request.Title) != post.Title
            || PersianText.Normalize(request.Excerpt) != post.Excerpt
            || PersianText.NormalizeLetters(request.Body) != post.Body;
        var publishChanged = request.Publish != post.IsPublished;
        if (request.Merchandising is { } merchandising)
        {
            if (await ValidateMerchandisingAsync(merchandising, ct) is { } error) return error;
            if (merchandising.IsCollection != post.IsCollection || merchandising.CoverMediaId != post.CoverMediaId ||
                !merchandising.ProductIds.SequenceEqual(post.RelatedProductIds) || !merchandising.CategoryIds.SequenceEqual(post.RelatedCategoryIds))
            {
                post.SetMerchandising(merchandising.IsCollection, merchandising.CoverMediaId, merchandising.ProductIds, merchandising.CategoryIds, clock.GetUtcNow().UtcDateTime);
                contentChanged = true;
            }
        }
        if (contentChanged || publishChanged)
        {
            var now = clock.GetUtcNow().UtcDateTime;
            post.Apply(request.Title, request.Excerpt, request.Body, request.Publish, currentUser.UserId, now);
            if (contentChanged)
            {
                db.BlogAuditLogs.Add(BlogAuditLog.Create(post.Slug, BlogAuditLog.Updated, currentUser.UserId, now));
            }

            if (publishChanged)
            {
                db.BlogAuditLogs.Add(BlogAuditLog.Create(
                    post.Slug, request.Publish ? BlogAuditLog.Published : BlogAuditLog.Unpublished, currentUser.UserId, now));
            }

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict();
            }
        }
        else
        {
            // Nothing changed, but a stale editor should still be told: compare against the stored version.
            var current = await db.BlogPosts.AsNoTracking().Where(p => p.Id == id).Select(p => p.RowVersion).SingleAsync(ct);
            if (!current.SequenceEqual(request.RowVersion))
            {
                return Conflict();
            }
        }

        return (await LoadAsync(id, ct))!;
    }

    public async Task<Result> DeleteAsync(int id, CancellationToken ct)
    {
        var post = await db.BlogPosts.SingleOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return Result.Failure(NotFound());
        }

        // Hard delete: its addresses answer 410 from now on, in the same transaction.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.BlogPosts.Remove(post);
        db.BlogAuditLogs.Add(BlogAuditLog.Create(post.Slug, BlogAuditLog.Deleted, currentUser.UserId, clock.GetUtcNow().UtcDateTime));
        await db.SaveChangesAsync(ct);
        await routes.MarkGoneAsync(RouteTargetTypes.BlogPost, id, ct);
        await tx.CommitAsync(ct);
        await routes.CompleteAsync(ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<BlogAuditEntryDto>>> AuditAsync(int id, CancellationToken ct)
    {
        var slug = await db.BlogPosts.AsNoTracking().Where(p => p.Id == id).Select(p => p.Slug).SingleOrDefaultAsync(ct);
        if (slug is null)
        {
            return NotFound();
        }

        IReadOnlyList<BlogAuditEntryDto> rows = await (
                from a in db.BlogAuditLogs.AsNoTracking()
                where a.Slug == slug
                join u in db.Users.AsNoTracking() on a.AdminUserId equals u.Id into users
                from u in users.DefaultIfEmpty()
                orderby a.AtUtc descending, a.Id descending
                select new BlogAuditEntryDto(a.AtUtc, a.Action, u.UserName))
            .Take(30)
            .ToListAsync(ct);
        return Result<IReadOnlyList<BlogAuditEntryDto>>.Success(rows);
    }

    private async Task<AdminBlogPostDto?> LoadAsync(int id, CancellationToken ct)
    {
        var result = await (
                from p in db.BlogPosts.AsNoTracking()
                where p.Id == id
                join u in db.Users.AsNoTracking() on p.UpdatedByUserId equals u.Id into users
                from u in users.DefaultIfEmpty()
                select new AdminBlogPostDto(
                    p.Id, p.Slug, p.Title, p.Excerpt, p.Body, p.IsPublished, p.PublishedAtUtc, p.UpdatedAtUtc, u.UserName, p.RowVersion))
            .SingleOrDefaultAsync(ct);
        if (result is null) return null;
        var post = await db.BlogPosts.AsNoTracking().SingleAsync(p => p.Id == id, ct);
        var targets = await linkTargets.DescribeAsync(post.RelatedProductIds.Select(i => (RouteTargetTypes.Product, i))
            .Concat(post.RelatedCategoryIds.Select(i => (RouteTargetTypes.Category, i))).ToHashSet(), ct);
        var cover = await db.SiteMedia.AsNoTracking().SingleOrDefaultAsync(m => m.Id == post.CoverMediaId, ct);
        return result with
        {
            Merchandising = new AdminBlogMerchandisingDto(post.IsCollection,
                cover is null ? null : new AdminCategoryCoverDto(cover.Id, media.GetUrl(cover.Path), cover.Width, cover.Height),
                post.RelatedProductIds.Select(i => targets.GetValueOrDefault($"product:{i}")).OfType<SiteLinkTargetDto>().ToList(),
                post.RelatedCategoryIds.Select(i => targets.GetValueOrDefault($"category:{i}")).OfType<SiteLinkTargetDto>().ToList()),
        };
    }

    private async Task<Error?> ValidateMerchandisingAsync(BlogMerchandisingRequest request, CancellationToken ct)
    {
        var products = request.ProductIds;
        var categories = request.CategoryIds;
        if (products is null || categories is null || products.Count > 12 || categories.Count > 12 ||
            products.Any(id => id <= 0) || categories.Any(id => id <= 0) ||
            products.Distinct().Count() != products.Count || categories.Distinct().Count() != categories.Count)
            return Error.Validation(new Dictionary<string, string[]> { ["merchandising"] = ["api.validation.site-invalid"] });
        if (request.CoverMediaId is { } coverId && !await db.SiteMedia.AnyAsync(m => m.Id == coverId && m.Purpose == "banner", ct))
            return Error.Validation(new Dictionary<string, string[]> { ["coverMediaId"] = ["api.validation.category-cover"] });
        if (await db.Products.CountAsync(p => products.Contains(p.Id), ct) != products.Count ||
            await db.Categories.CountAsync(c => categories.Contains(c.Id), ct) != categories.Count)
            return Error.Validation(new Dictionary<string, string[]> { ["merchandising"] = ["api.validation.site-invalid"] });
        return null;
    }

    private static Error NotFound() => Error.NotFound("post_not_found", "api.error.post-not-found");

    private static Error Conflict() =>
        Error.Conflict("concurrent_update", "api.error.post-concurrent-update");
}
