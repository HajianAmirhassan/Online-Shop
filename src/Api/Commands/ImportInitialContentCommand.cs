using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Shop.Application.Catalog;
using Shop.Application.Site;
using Shop.Domain.Blog;
using Shop.Domain.Content;
using Shop.Domain.Common;
using Shop.Domain.Routing;
using Shop.Domain.Settings;
using Shop.Domain.Site;
using Shop.Infrastructure;
using Shop.Infrastructure.Content;
using Shop.Infrastructure.Persistence;
using Shop.Infrastructure.Routing;

namespace Shop.Api.Commands;

/// <summary>
/// <c>dotnet Shop.Api.dll import-initial-content [--dry-run]</c>: reads the manifest <c>tools/content-scrape</c>
/// produced (never the network) and the content-page text baked into <see cref="ContentSeeds"/>, and applies them
/// to the database. One transaction: any error means nothing is written. Idempotent (a second run changes nothing).
///
/// Overwrite rule, owner edits always win: an existing content page or store setting field is overwritten ONLY when
/// its current value is still exactly the value <see cref="ContentSeeds"/>/<c>StoreDefaultsOptions</c> seeded
/// before this import existed (<see cref="PreviousPageDefaults"/> / <see cref="PreviousStoreDefaults"/>); any other
/// current value is left alone and printed as "kept (edited by owner)". Blog posts are create-only by slug: this
/// command never updates or removes one. Never touches payment fields (CardNumber, CardHolderName, BankName,
/// CardToCardEnabled).
/// </summary>
public static class ImportInitialContentCommand
{
    public const string Usage = "Usage: import-initial-content [--dry-run]";

    private sealed record ManifestImage(string File, string Alt);
    private sealed record ManifestPost(string Slug, string Title, string Excerpt, string Body, DateTime PublishedAtUtc, ManifestImage Image);
    private sealed record ManifestHeroSlide(
        string File, string Alt, string Title, string Text, string LinkLabel, string? Link,
        string? EntityType, string? EntitySlug, int SourceWidth, int SourceHeight, int OutputWidth, int OutputHeight, bool LowResolution);
    private sealed record Manifest(List<ManifestPost> Posts, List<ManifestHeroSlide>? Hero);

    private const string HeroBlockType = "hero";

    /// <summary>
    /// The one placeholder hero slide every fresh install still seeds (<see cref="Shop.Infrastructure.Site.SiteDefaults"/>'s
    /// <c>Home()</c>). A Home hero still exactly this is untouched and safe to replace with the real scraped slides;
    /// anything else (manually edited, or already carrying the real slides) is left alone.
    /// </summary>
    private static readonly HeroSlide PreviousHeroSlide = new()
    {
        Title = "ترکیبی از کلاسیک و مدرن",
        Text = "شکوه و زیبایی با لوسترها قصر روشنایی",
        LinkLabel = "مشاهده محصولات",
        Link = "/search",
    };

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    /// <summary>
    /// The exact title/body every content page was seeded with before this import existed. A page still exactly
    /// equal to its entry here (title and, line-ending-normalized, body) has never been opened in the admin and is
    /// safe to overwrite; anything else is an owner edit and is left alone.
    /// </summary>
    private static readonly Dictionary<string, (string Title, string Body)> PreviousPageDefaults = new()
    {
        [ContentSlugs.About] = ("دربارهٔ ما", ContentSeeds.PreviousAboutBody),
        [ContentSlugs.Contact] = ("تماس با ما", ContentSeeds.PreviousContactBody),
        [ContentSlugs.Terms] = ("شرایط و قوانین", ContentSeeds.PreviousTermsBody),
        [ContentSlugs.Returns] = ("مرجوعی و بازگشت کالا", ContentSeeds.PreviousReturnsBody),
        [ContentSlugs.Privacy] = ("حریم خصوصی", ContentSeeds.PreviousPrivacyBody),
    };

    /// <summary>The exact empty-string store-setting fields seeded before this import existed.</summary>
    private static class PreviousStoreDefaults
    {
        public const string StorePhone = "";
        public const string StoreAddress = "";
        public const string InstagramHandle = "";
    }

    // The checked-out line endings (LF vs CRLF) of ContentSeeds.cs's raw string literals are not meaningful here —
    // only the text — so both sides are compared with line endings normalized to LF.
    private static string Lf(string value) => value.Replace("\r\n", "\n");

    private static bool CanAttachCover(BlogPost post, ManifestPost source) =>
        !post.IsPublished && post.PublishedAtUtc is null && post.UpdatedByUserId is null && post.CoverMediaId is null &&
        Lf(post.Body) == Lf(PersianText.NormalizeLetters(source.Body)) &&
        post.Title == PersianText.Normalize(source.Title) &&
        post.Excerpt == PersianText.Normalize(source.Excerpt);

    public static async Task<int> RunAsync(string[] args)
    {
        var dryRun = false;
        foreach (var arg in args)
        {
            if (arg != "--dry-run")
            {
                Console.Error.WriteLine($"Unknown argument '{arg}'.");
                Console.Error.WriteLine(Usage);
                return 2;
            }

            dryRun = true;
        }

        var contentDir = Environment.GetEnvironmentVariable("CONTENT_IMPORT_DIR")
            ?? Path.Combine(AppContext.BaseDirectory, "SeedData", "initial-content");
        var manifestPath = Path.Combine(contentDir, "manifest.json");
        if (!File.Exists(manifestPath))
        {
            Console.Error.WriteLine($"No manifest at {manifestPath}. Run tools/content-scrape/scrape.mjs first.");
            return 1;
        }

        var manifest = JsonSerializer.Deserialize<Manifest>(await File.ReadAllTextAsync(manifestPath), JsonOptions)
            ?? throw new InvalidOperationException("Empty manifest.");

        var builder = WebApplication.CreateBuilder([]);
        builder.Logging.SetMinimumLevel(LogLevel.Warning);
        builder.Host.UseDefaultServiceProvider(options =>
        {
            options.ValidateOnBuild = false;
            options.ValidateScopes = false;
        });
        builder.Services.AddInfrastructure(builder.Configuration, builder.Environment);
        await using var app = builder.Build();
        await using var scope = app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<DatabaseInitializer>().InitializeAsync(CancellationToken.None);

        var db = scope.ServiceProvider.GetRequiredService<ShopDbContext>();
        var media = scope.ServiceProvider.GetRequiredService<IMediaStorage>();
        var clock = scope.ServiceProvider.GetRequiredService<TimeProvider>();
        var now = clock.GetUtcNow().UtcDateTime;

        var pages = await db.ContentPages.Where(p => PreviousPageDefaults.Keys.Contains(p.Slug)).ToDictionaryAsync(p => p.Slug);
        var storeSetting = await db.StoreSettings.FirstOrDefaultAsync();
        var existingPostSlugs = await db.BlogPosts.Select(p => p.Slug).ToHashSetAsync();

        var seedsBySlug = ContentSeeds.All.ToDictionary(s => s.Slug);
        var pagesToUpdate = new List<string>();
        foreach (var slug in ContentSlugs.All)
        {
            if (!pages.TryGetValue(slug, out var page))
            {
                Console.WriteLine($"{slug}: no content page row yet (run the app once to seed it first) — skipped");
                continue;
            }

            var (previousTitle, previousBody) = PreviousPageDefaults[slug];
            var importedDraft = slug switch
            {
                ContentSlugs.About => ContentSeeds.ImportedAboutBodyV1,
                ContentSlugs.Contact => ContentSeeds.ImportedContactBodyV1,
                _ => null,
            };
            var willUpdate = page.Title == previousTitle &&
                (Lf(page.Body) == Lf(PersianText.NormalizeLetters(previousBody)) ||
                    importedDraft is not null && Lf(page.Body) == Lf(PersianText.NormalizeLetters(importedDraft)));
            Console.WriteLine(willUpdate ? $"{slug}: update (still the previous seeded draft)" : $"{slug}: kept (edited by owner)");
            if (willUpdate)
            {
                pagesToUpdate.Add(slug);
            }
        }

        var storeFieldChanges = new List<(string Field, string Old, string New)>();
        if (storeSetting is not null)
        {
            if (storeSetting.StorePhone == PreviousStoreDefaults.StorePhone && storeSetting.StorePhone != "۰۲۱۳۳۹۴۵۳۱۹ / ۰۲۱۳۳۹۴۵۵۱۶")
            {
                storeFieldChanges.Add(("storePhone", storeSetting.StorePhone, "۰۲۱۳۳۹۴۵۳۱۹ / ۰۲۱۳۳۹۴۵۵۱۶"));
            }

            if (storeSetting.StoreAddress == PreviousStoreDefaults.StoreAddress && storeSetting.StoreAddress != "تهران، ابتدای خیابان لاله‌زار نو، پلاک ۴۳۴")
            {
                storeFieldChanges.Add(("storeAddress", storeSetting.StoreAddress, "تهران، ابتدای خیابان لاله‌زار نو، پلاک ۴۳۴"));
            }

            if (storeSetting.InstagramHandle == PreviousStoreDefaults.InstagramHandle && storeSetting.InstagramHandle != "parsagallery2020")
            {
                storeFieldChanges.Add(("instagramHandle", storeSetting.InstagramHandle, "parsagallery2020"));
            }

            foreach (var (field, oldValue, newValue) in storeFieldChanges)
            {
                Console.WriteLine($"store setting '{field}': update ('{oldValue}' -> '{newValue}')");
            }

            var untouchedFields = new[] { "storePhone", "storeAddress", "instagramHandle" }.Except(storeFieldChanges.Select(c => c.Field));
            foreach (var field in untouchedFields)
            {
                Console.WriteLine($"store setting '{field}': kept (edited by owner, or already matches)");
            }
        }
        else
        {
            Console.WriteLine("store settings: no row yet (run the app once to seed it first) — skipped");
        }

        var postsToCreate = manifest.Posts.Where(p => !existingPostSlugs.Contains(p.Slug)).OrderBy(p => p.Slug).ToList();
        var postsToSkip = manifest.Posts.Count - postsToCreate.Count;
        Console.WriteLine($"blog posts: {postsToCreate.Count} to create, {postsToSkip} already exist (skipped by slug).");
        foreach (var post in postsToCreate)
        {
            Console.WriteLine($"  create {post.Slug} (published {post.PublishedAtUtc:yyyy-MM-dd})");
        }

        var covers = new Dictionary<string, (byte[] Bytes, ImageInfo Image)>();
        var manifestSlugs = manifest.Posts.Select(p => p.Slug).ToArray();
        var existingPosts = await db.BlogPosts.Where(p => manifestSlugs.Contains(p.Slug)).ToDictionaryAsync(p => p.Slug);
        foreach (var source in manifest.Posts)
        {
            if (existingPosts.TryGetValue(source.Slug, out var existing) && !CanAttachCover(existing, source)) continue;
            var file = source.Image?.File;
            if (string.IsNullOrEmpty(file) || Path.GetFileName(file) != file) continue;
            var imagePath = Path.Combine(contentDir, "images", file);
            if (!File.Exists(imagePath)) continue;
            var bytes = await File.ReadAllBytesAsync(imagePath);
            var image = ImageProbe.Probe(bytes);
            if (image is not null) covers.Add(source.Slug, (bytes, image));
        }
        Console.WriteLine($"blog covers: {covers.Count} to attach.");

        var heroSlidesManifest = manifest.Hero ?? [];
        HeroImportPlan? heroPlan = null;
        if (heroSlidesManifest.Count > 0)
        {
            var homeRows = await db.SiteConfigVersions.Where(v => v.Kind == SiteKind.Home && v.State != SiteState.Archived).ToListAsync();
            var publishedHome = homeRows.FirstOrDefault(r => r.State == SiteState.Published);
            var draftHome = homeRows.FirstOrDefault(r => r.State == SiteState.Draft);
            if (publishedHome is null)
            {
                Console.WriteLine("home hero: no Home config yet (run the app once to seed it first) — skipped");
            }
            else
            {
                var effectiveRow = draftHome ?? publishedHome;
                var heroData = (SiteJson.TryDeserialize(SiteKind.Home, effectiveRow.Payload) as HomePayload)
                    ?.Blocks.FirstOrDefault(b => b.Type == HeroBlockType)?.Data as HeroData;
                var targetTitles = heroSlidesManifest.Select(s => s.Title).ToList();
                if ((heroData?.Slides.Select(s => s.Title) ?? []).SequenceEqual(targetTitles))
                {
                    Console.WriteLine("home hero: already imported — unchanged");
                }
                else if (heroData is { AutoplaySeconds: 0 or 6, Slides.Count: 1 } && SameSlide(heroData.Slides[0], PreviousHeroSlide))
                {
                    Console.WriteLine($"home hero: {heroSlidesManifest.Count} slide(s) to import into the {(draftHome is null ? "new" : "existing")} draft");
                    heroPlan = new HeroImportPlan(draftHome, publishedHome);
                }
                else
                {
                    Console.WriteLine("home hero: kept (edited by owner)");
                }
            }
        }

        if (dryRun)
        {
            Console.WriteLine("Dry run: nothing written.");
            return 0;
        }

        var savedMediaPaths = new List<string>();
        await using var tx = await db.Database.BeginTransactionAsync();
        try
        {
            if (heroPlan is not null)
            {
                await ImportHeroAsync(db, media, contentDir, heroSlidesManifest, heroPlan, savedMediaPaths, now);
            }

            foreach (var slug in pagesToUpdate)
            {
                var seed = seedsBySlug[slug];
                pages[slug].Apply(seed.Title, seed.Body, null, now);
                db.ContentAuditLogs.Add(ContentAuditLog.Create(slug, null, titleChanged: true, bodyChanged: true, now));
            }

            if (storeSetting is not null && storeFieldChanges.Count > 0)
            {
                var updated = storeSetting.Values;
                foreach (var (field, _, newValue) in storeFieldChanges)
                {
                    updated = field switch
                    {
                        "storePhone" => updated with { StorePhone = newValue },
                        "storeAddress" => updated with { StoreAddress = newValue },
                        "instagramHandle" => updated with { InstagramHandle = newValue },
                        _ => updated,
                    };
                }

                storeSetting.Apply(updated, null, now);
                foreach (var (field, oldValue, newValue) in storeFieldChanges)
                {
                    db.SettingsAuditLogs.Add(SettingsAuditLog.Create(null, field, oldValue, newValue, now));
                }
            }

            foreach (var manifestPost in postsToCreate)
            {
                var post = BlogPost.Create(manifestPost.Slug, manifestPost.Title, manifestPost.Excerpt, manifestPost.Body, publish: false, userId: null, now);
                db.BlogPosts.Add(post);
                db.BlogAuditLogs.Add(BlogAuditLog.Create(manifestPost.Slug, BlogAuditLog.Created, null, now));
            }

            await db.SaveChangesAsync();
            // Only untouched imported drafts without an existing cover receive their original cover.
            foreach (var (slug, cover) in covers)
            {
                var post = await db.BlogPosts.SingleAsync(p => p.Slug == slug);
                var (bytes, image) = cover;
                await using var stream = new MemoryStream(bytes);
                var storedPath = await media.SaveAsync(stream, "site", image.Extension, null, CancellationToken.None);
                savedMediaPaths.Add(storedPath);
                var mediaRow = SiteMedia.Create(storedPath, image.ContentType, image.Width, image.Height, bytes.Length, "banner", null, now);
                db.SiteMedia.Add(mediaRow);
                await db.SaveChangesAsync();
                post.SetMerchandising(post.IsCollection, mediaRow.Id, post.RelatedProductIds, post.RelatedCategoryIds, now);
                await db.SaveChangesAsync();
            }
            await tx.CommitAsync();
        }
        catch
        {
            await tx.RollbackAsync();
            foreach (var path in savedMediaPaths)
            {
                await media.DeleteAsync(path, CancellationToken.None);
            }

            throw;
        }

        // Same backfill ImportInitialCatalogCommand runs: new blog posts need a route, and the route table is only
        // seeded once at API startup.
        await scope.ServiceProvider.GetRequiredService<RouteSeeder>().EnsureAsync(CancellationToken.None);

        Console.WriteLine($"Updated {pagesToUpdate.Count} content page(s), " +
            $"{storeFieldChanges.Count} store setting field(s), created {postsToCreate.Count} blog post(s), " +
            $"imported {(heroPlan is null ? 0 : heroSlidesManifest.Count)} hero slide(s).");
        return 0;
    }

    private sealed record HeroImportPlan(SiteConfigVersion? Draft, SiteConfigVersion Published);

    private static bool SameSlide(HeroSlide a, HeroSlide b) =>
        a.MediaId == b.MediaId && a.Title == b.Title && a.Text == b.Text && a.LinkLabel == b.LinkLabel && a.Link == b.Link && a.Entity is null && b.Entity is null;

    /// <summary>
    /// Uploads the scraped hero images as <see cref="SiteMedia"/>, resolves each slide's entity link by slug, and
    /// writes the resulting slides into the Home draft's hero block (creating the draft from the published payload
    /// first when <see cref="HeroImportPlan.Draft"/> is null). Called inside the caller's transaction.
    /// </summary>
    private static async Task ImportHeroAsync(
        ShopDbContext db, IMediaStorage media, string contentDir, List<ManifestHeroSlide> manifestSlides, HeroImportPlan plan, List<string> savedMediaPaths, DateTime now)
    {
        var category = await db.Categories.Where(c => c.Slug == "chandeliers").Select(c => new { c.Id, c.Name }).SingleOrDefaultAsync();
        var contactPage = await db.ContentPages.Where(p => p.Slug == ContentSlugs.Contact).Select(p => new { p.Id, p.Title }).SingleOrDefaultAsync();

        var slides = new List<HeroSlide>();
        foreach (var slide in manifestSlides)
        {
            LinkEntity? entity = null;
            if (slide.EntityType == RouteTargetTypes.Category)
            {
                if (category is not null) entity = new LinkEntity { Type = RouteTargetTypes.Category, Id = category.Id, Label = category.Name };
                else Console.WriteLine($"  hero slide '{slide.Title}': category '{slide.EntitySlug}' not found — link left empty");
            }
            else if (slide.EntityType == RouteTargetTypes.ContentPage)
            {
                if (contactPage is not null) entity = new LinkEntity { Type = RouteTargetTypes.ContentPage, Id = contactPage.Id, Label = contactPage.Title };
                else Console.WriteLine($"  hero slide '{slide.Title}': content page '{slide.EntitySlug}' not found — link left empty");
            }

            var sourcePath = Path.Combine(contentDir, "images", slide.File);
            await using var fileStream = File.OpenRead(sourcePath);
            var storedPath = await media.SaveAsync(fileStream, "site", ".webp", null, CancellationToken.None);
            savedMediaPaths.Add(storedPath);
            var mediaRow = SiteMedia.Create(storedPath, "image/webp", slide.OutputWidth, slide.OutputHeight, new FileInfo(sourcePath).Length, "hero", null, now);
            db.SiteMedia.Add(mediaRow);
            await db.SaveChangesAsync(); // assigns mediaRow.Id, needed on the HeroSlide below

            slides.Add(new HeroSlide
            {
                MediaId = mediaRow.Id,
                Alt = slide.Alt,
                Title = slide.Title,
                Text = slide.Text,
                LinkLabel = slide.LinkLabel,
                Link = entity is null ? slide.Link : null,
                Entity = entity,
            });
        }

        var baseRow = plan.Draft ?? plan.Published;
        var basePayload = (HomePayload)SiteJson.TryDeserialize(SiteKind.Home, baseRow.Payload)!;
        var newPayload = basePayload with
        {
            Blocks = basePayload.Blocks.Select(b => b.Type == HeroBlockType ? b with { Data = new HeroData { AutoplaySeconds = 6, Slides = slides } } : b).ToList(),
        };
        var json = SiteJson.Serialize(newPayload);
        if (plan.Draft is null)
        {
            db.SiteConfigVersions.Add(SiteConfigVersion.NewDraft(SiteKind.Home, json, null, now));
        }
        else
        {
            plan.Draft.SetPayload(json, null, now);
        }

        db.SiteAuditLogs.Add(SiteAuditLog.Create(SiteKind.Home, SiteAuditAction.Saved, null, "hero: imported old-site slides into draft", null, now));
    }
}
