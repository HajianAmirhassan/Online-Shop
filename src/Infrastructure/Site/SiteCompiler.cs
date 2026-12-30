using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Shop.Application.Blog;
using Shop.Application.Catalog;
using Shop.Application.Routing;
using Shop.Application.Site;
using Shop.Domain.Catalog;
using Shop.Domain.Routing;
using Shop.Domain.Site;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure.Site;

/// <summary>
/// Turns the stored payloads into the document the storefront reads: media ids become URLs, category and product ids become
/// slugs, disabled blocks and anything that can no longer be resolved are left out. A kind without a usable version falls back
/// to the built-in defaults, so the document is always complete.
/// </summary>
internal sealed class SiteCompiler(ShopDbContext db, IMediaStorage media, IRouteTable routes, ISiteLinkTargets linkTargets, IBlogService blog)
{
    /// <summary>Name, path and state of every entity the compiled links point to, read once per compile.</summary>
    private IReadOnlyDictionary<string, SiteLinkTargetDto> _targets = new Dictionary<string, SiteLinkTargetDto>();

    public async Task<SiteConfigDto> CompileAsync(bool useDrafts, CancellationToken ct)
    {
        var rows = await db.SiteConfigVersions.AsNoTracking()
            .Where(v => v.State == SiteState.Published || (useDrafts && v.State == SiteState.Draft))
            .ToListAsync(ct);

        object PayloadOf(SiteKind kind)
        {
            var row = (useDrafts ? rows.FirstOrDefault(r => r.Kind == kind && r.State == SiteState.Draft) : null)
                ?? rows.FirstOrDefault(r => r.Kind == kind && r.State == SiteState.Published);
            return (row is null ? null : SiteJson.TryDeserialize(kind, row.Payload)) ?? SiteDefaults.ForKind(kind);
        }

        var theme = (ThemePayload)PayloadOf(SiteKind.Theme);
        var home = SiteDefaults.UpgradeHomeLayout((HomePayload)PayloadOf(SiteKind.Home));
        var chrome = (ChromePayload)PayloadOf(SiteKind.Chrome);
        var seo = (SeoPayload)PayloadOf(SiteKind.Seo);
        var badges = (BadgesPayload)PayloadOf(SiteKind.Badges);

        var mediaIds = new HashSet<int>();
        foreach (var payload in new object[] { theme, home, seo })
        {
            mediaIds.UnionWith(SitePayloadValidator.CollectReferences(payload).MediaIds);
        }

        var linked = new HashSet<(string Type, int Id)>();
        foreach (var payload in new object[] { chrome, home, badges })
        {
            linked.UnionWith(SitePayloadValidator.CollectReferences(payload).LinkEntities);
        }

        _targets = await linkTargets.DescribeAsync(linked, ct);

        var files = await db.SiteMedia.AsNoTracking().Where(m => mediaIds.Contains(m.Id)).ToDictionaryAsync(m => m.Id, ct);

        SiteImageRefDto? Image(int? id) =>
            id is { } key && files.TryGetValue(key, out var file) ? new SiteImageRefDto(media.GetUrl(file.Path), file.Width, file.Height) : null;

        var themeDto = new SiteThemeDto(
            theme.Primary, theme.Secondary, theme.Accent, theme.Background, theme.Surface, theme.Text, theme.Success, theme.Warning, theme.Danger,
            theme.Font, theme.Radius,
            theme.Logo is { } logo && Image(logo.MediaId) is { } logoImage ? new SiteLogoDto(logoImage.Url, logo.Alt, logoImage.Width, logoImage.Height) : null,
            Image(theme.Favicon?.MediaId));

        var seoDto = new SiteSeoDto(seo.SiteName, seo.TitleTemplate, seo.HomeTitle, seo.DefaultDescription, Image(seo.DefaultOgMediaId), seo.SearchConsoleToken, seo.Ga4Id);

        var social = new Dictionary<string, string>();
        void AddSocial(string key, string? url)
        {
            if (!string.IsNullOrEmpty(url))
            {
                social[key] = url;
            }
        }

        AddSocial("telegram", chrome.Social.Telegram);
        AddSocial("whatsapp", chrome.Social.Whatsapp);
        AddSocial("aparat", chrome.Social.Aparat);
        AddSocial("twitter", chrome.Social.Twitter);
        AddSocial("pinterest", chrome.Social.Pinterest);
        AddSocial("youtube", chrome.Social.Youtube);
        AddSocial("linkedin", chrome.Social.Linkedin);
        var chromeDto = new SiteChromeDto(ResolveAnnouncement(chrome.Announcement), ResolveMenu(chrome.HeaderMenu), ResolveFooter(chrome.Footer), social);

        var compiledBadges = badges with
        {
            ProductRules = badges.ProductRules.Select(rule => rule with { Path = Resolve(null, rule.Entity) })
                .Where(rule => rule.Path is not null).Select(rule => rule with { Entity = null }).ToList(),
        };
        return new SiteConfigDto(VersionOf(rows, useDrafts), themeDto, await CompileHomeAsync(home, Image, ct), chromeDto, seoDto, compiledBadges);
    }

    /// <summary>
    /// The URL a link points to NOW: the entity's current path (so a path change shows up with no redirect hop), the typed URL
    /// for a custom link, or null when the entity was deleted or is not published (the caller hides the link; it comes back by
    /// itself once the entity is published, because the stored reference is untouched).
    /// </summary>
    private string? Resolve(string? link, LinkEntity? entity)
    {
        if (entity is null)
        {
            return string.IsNullOrEmpty(link) ? null : link;
        }

        return _targets.TryGetValue($"{entity.Type}:{entity.Id}", out var target) && target is { State: LinkStates.Published }
            ? routes.CurrentPathOf(entity.Type, entity.Id)
            : null;
    }

    private AnnouncementBar ResolveAnnouncement(AnnouncementBar bar) => bar with { Link = Resolve(bar.Link, bar.Entity), Entity = null };

    private List<MenuItem> ResolveMenu(List<MenuItem> menu)
    {
        var result = new List<MenuItem>();
        foreach (var item in menu)
        {
            var children = item.Children
                .Select(c => (Child: c, Link: Resolve(c.Link, c.Entity)))
                .Where(c => c.Link is not null)
                .Select(c => c.Child with { Link = c.Link!, Entity = null })
                .ToList();
            var link = Resolve(item.Link, item.Entity);
            // An item that led nowhere without its link (no children, not the category list) is hidden with it.
            if (link is null && children.Count == 0 && !item.AllCategories)
            {
                continue;
            }

            result.Add(item with { Link = link, Entity = null, Children = children });
        }

        return result;
    }

    private FooterContent ResolveFooter(FooterContent footer)
    {
        var columns = new List<FooterColumn>();
        foreach (var column in footer.Columns)
        {
            var links = column.Links
                .Select(l => (Link: l, Url: Resolve(l.Link, l.Entity)))
                .Where(l => l.Url is not null)
                .Select(l => l.Link with { Link = l.Url!, Entity = null })
                .ToList();
            if (links.Count == 0 && column.Links.Count > 0)
            {
                continue;
            }

            columns.Add(column with { Links = links });
        }

        return footer with { Columns = columns };
    }

    private async Task<SiteHomeDto> CompileHomeAsync(HomePayload home, Func<int?, SiteImageRefDto?> image, CancellationToken ct)
    {
        var categories = await db.Categories.AsNoTracking().Include(c => c.CoverMedia).Where(c => c.IsActive).ToListAsync(ct);
        var byId = categories.ToDictionary(c => c.Id);
        var blocks = new List<SiteBlockDto>();

        foreach (var block in home.Blocks.Where(b => b.Enabled && b.Data is not null))
        {
            object? data = block.Data switch
            {
                HeroData hero => CompileHero(hero, image),
                CategoryTilesData tiles => await CompileTilesAsync(tiles, categories, byId, image, ct),
                ProductRowData row => await CompileRowAsync(row, byId, ct),
                TextBlockData text => new SiteTextDataDto(text.Heading, text.Body),
                BannerData banner => (image(banner.MediaId) ?? (banner.UseDefaultImage ? new SiteImageRefDto("/home/interior.webp", 1600, 806) : null)) is { } bannerImage
                    ? new SiteBannerDataDto(bannerImage, banner.Alt, Resolve(banner.Link, banner.Entity), banner.Height, banner.Title, banner.Text, banner.LinkLabel, banner.StartsAt, banner.EndsAt)
                    : null,
                FeaturesData features => new SiteFeaturesDataDto(features.Items.Select(i => new SiteFeatureItemDto(i.Icon, i.Title, i.Text)).ToList()),
                BlogPostsData posts => await CompileBlogPostsAsync(posts, ct),
                _ => null,
            };
            if (data is not null)
            {
                blocks.Add(new SiteBlockDto(block.Id, block.Type, data));
            }
        }

        return new SiteHomeDto(blocks, home.EffectiveStyle());
    }

    private SiteHeroDataDto? CompileHero(HeroData hero, Func<int?, SiteImageRefDto?> image)
    {
        var slides = new List<SiteHeroSlideDto>();
        foreach (var slide in hero.Slides)
        {
            var picture = image(slide.MediaId);
            // A slide whose image is gone still works as a text slide when it has a title.
            if (picture is null && string.IsNullOrEmpty(slide.Title))
            {
                continue;
            }

            var link = Resolve(slide.Link, slide.Entity);
            var mobilePicture = image(slide.MobileMediaId);
            slides.Add(new SiteHeroSlideDto(picture, mobilePicture, slide.Alt, slide.Title, slide.Text, link is null ? string.Empty : slide.LinkLabel, link, slide.Overlay));
        }

        return slides.Count == 0 ? null : new SiteHeroDataDto(hero.AutoplaySeconds, hero.Transition, hero.AutoFill, hero.MaxSlides, slides);
    }

    private async Task<SiteCategoryTilesDataDto?> CompileTilesAsync(
        CategoryTilesData tiles, List<Category> categories, Dictionary<int, Category> byId, Func<int?, SiteImageRefDto?> image, CancellationToken ct)
    {
        var items = new List<SiteCategoryTileDto>();
        foreach (var item in tiles.Items)
        {
            if (!byId.TryGetValue(item.CategoryId, out var category))
            {
                continue;
            }

            var imageUrl = image(item.MediaId)?.Url;
            if (imageUrl is null && category.CoverMedia is { } cover)
            {
                imageUrl = media.GetUrl(cover.Path);
            }
            if (imageUrl is null)
            {
                var ids = categories.Where(c => c.Id == category.Id || c.ParentId == category.Id).Select(c => c.Id).ToList();
                var imagePath = await db.Products.AsNoTracking()
                    .Where(p => p.Status == ProductStatus.Published && ids.Contains(p.CategoryId))
                    .OrderByDescending(p => p.CreatedAtUtc)
                    .Select(p => p.Images.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i => i.Path).FirstOrDefault())
                    .Where(path => path != null)
                    .FirstOrDefaultAsync(ct);
                imageUrl = imagePath is null ? null : media.GetUrl(imagePath);
            }
            items.Add(new SiteCategoryTileDto(string.IsNullOrEmpty(item.Label) ? category.Name : item.Label, category.Slug, imageUrl));
        }

        return items.Count < 2 ? null : new SiteCategoryTilesDataDto(items, tiles.Title);
    }

    private async Task<SiteProductRowDataDto?> CompileRowAsync(ProductRowData row, Dictionary<int, Category> byId, CancellationToken ct)
    {
        var link = Resolve(row.Link, row.Entity);
        switch (row.Source)
        {
            case "category":
                return row.CategoryId is { } id && byId.TryGetValue(id, out var category)
                    ? new SiteProductRowDataDto(row.Title, row.Source, row.Limit, category.Slug, [], link ?? routes.CurrentPathOf(RouteTargetTypes.Category, category.Id) ?? RouteTargetTypes.DefaultPath(RouteTargetTypes.Category, category.Slug), row.RequireImage, row.StartsAt, row.EndsAt, row.Layout)
                    : null;
            case "handpicked":
                var found = await db.Products.AsNoTracking()
                    .Where(p => row.ProductIds.Contains(p.Id) && p.Status == ProductStatus.Published && p.Variants.Any(v => v.IsActive))
                    .Select(p => new { p.Id, p.Slug })
                    .ToListAsync(ct);
                var slugs = row.ProductIds.Select(pid => found.FirstOrDefault(f => f.Id == pid)?.Slug).Where(s => s is not null).Select(s => s!).ToList();
                return slugs.Count == 0 ? null : new SiteProductRowDataDto(row.Title, row.Source, row.Limit, null, slugs, link, row.RequireImage, row.StartsAt, row.EndsAt, row.Layout);
            default:
                return new SiteProductRowDataDto(row.Title, row.Source, row.Limit, null, [], link, row.RequireImage, row.StartsAt, row.EndsAt, row.Layout);
        }
    }

    private async Task<SiteBlogPostsDataDto?> CompileBlogPostsAsync(BlogPostsData data, CancellationToken ct)
    {
        var posts = (await blog.ListAsync(1, ct)).Items.Take(data.Count).ToList();
        return posts.Count == 0 ? null : new SiteBlogPostsDataDto(posts, data.Title);
    }

    /// <summary>A short hash that changes whenever a published version (or, for the preview, a draft) changes.</summary>
    private static string VersionOf(List<SiteConfigVersion> rows, bool drafts)
    {
        var text = string.Join(';', rows.OrderBy(r => r.Kind).ThenBy(r => r.State)
            .Select(r => $"{r.Kind.ToRoute()}:{r.State.ToDb()}:{r.Version}:{r.Id}:{r.UpdatedAtUtc.Ticks}"));
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..12].ToLowerInvariant();
        return drafts ? "draft-" + hash : hash;
    }
}
