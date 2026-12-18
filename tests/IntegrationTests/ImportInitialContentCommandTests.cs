using Microsoft.EntityFrameworkCore;
using Shop.Api.Commands;
using Shop.Domain.Catalog;
using Shop.Domain.Content;
using Shop.Domain.Site;
using Shop.Infrastructure.Content;
using Shop.Infrastructure.Persistence;

namespace Shop.IntegrationTests;

/// <summary>
/// <c>import-initial-content</c> against a real throwaway database, with a tiny fixture manifest (never the real
/// scraped content, never the network).
/// </summary>
public sealed class ImportInitialContentCommandTests(ApiFixture fixture) : ApiTestBase(fixture)
{
    private sealed class EnvScope : IDisposable
    {
        private readonly Dictionary<string, string?> _previous = [];

        public EnvScope(params (string Name, string? Value)[] variables)
        {
            foreach (var (name, value) in variables)
            {
                _previous[name] = Environment.GetEnvironmentVariable(name);
                Environment.SetEnvironmentVariable(name, value);
            }
        }

        public void Dispose()
        {
            foreach (var (name, value) in _previous)
            {
                Environment.SetEnvironmentVariable(name, value);
            }
        }
    }

    private static string WriteFixtureContent(string manifestJson, params string[] heroImageFiles)
    {
        var dir = Path.Combine(Path.GetTempPath(), $"shop-content-import-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(dir, "images"));
        File.WriteAllText(Path.Combine(dir, "manifest.json"), manifestJson);
        foreach (var file in heroImageFiles)
        {
            File.WriteAllBytes(Path.Combine(dir, "images", file), [0x52, 0x49, 0x46, 0x46]); // dummy bytes; dimensions come from the manifest, not the file
        }

        return dir;
    }

    private const string HeroManifestTemplate = """
    {
      "posts": [],
      "hero": [
        { "file": "hero-1.webp", "alt": "اسلاید یک", "title": "اسلاید یک", "text": "", "linkLabel": "ورود",
          "link": "/search", "entityType": null, "entitySlug": null,
          "sourceWidth": 1920, "sourceHeight": 1071, "outputWidth": 1920, "outputHeight": 1071, "lowResolution": false },
        { "file": "hero-2.webp", "alt": "اسلاید دو", "title": "اسلاید دو", "text": "", "linkLabel": "مشاهده",
          "link": null, "entityType": "category", "entitySlug": "chandeliers",
          "sourceWidth": 1600, "sourceHeight": 806, "outputWidth": 1600, "outputHeight": 806, "lowResolution": false },
        { "file": "hero-3.webp", "alt": "اسلاید سه", "title": "اسلاید سه", "text": "", "linkLabel": "مشاوره",
          "link": null, "entityType": "contentPage", "entitySlug": "contact",
          "sourceWidth": 1920, "sourceHeight": 1080, "outputWidth": 1920, "outputHeight": 1080, "lowResolution": false }
      ]
    }
    """;

    private const string ManifestTemplate = """
    {
      "posts": [
        { "slug": "test-import-post-a", "title": "عنوان آزمایشی A", "excerpt": "خلاصهٔ آزمایشی A.",
          "body": "متن آزمایشی A.", "publishedAtUtc": "2019-09-01T00:00:00Z",
          "image": { "file": "a.webp", "alt": "عنوان آزمایشی A" } },
        { "slug": "test-import-post-b", "title": "عنوان آزمایشی B", "excerpt": "خلاصهٔ آزمایشی B.",
          "body": "متن آزمایشی B.", "publishedAtUtc": "2019-08-28T00:00:00Z",
          "image": { "file": "b.webp", "alt": "عنوان آزمایشی B" } }
      ]
    }
    """;

    [Fact]
    public async Task DryRun_WritesNothing_ThenRealRun_UpdatesUntouchedSeeds_KeepsEditedOnes_CreatesTwoPosts_ThenRerun_ChangesNothing()
    {
        var connection = ApiFixture.NewDatabaseConnectionString();
        var media = Path.Combine(Path.GetTempPath(), $"shop-content-import-media-{Guid.NewGuid():N}");
        var contentDir = WriteFixtureContent(ManifestTemplate);
        File.WriteAllBytes(Path.Combine(contentDir, "images", "a.webp"),
            Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="));
        var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connection).Options;
        try
        {
            using (new EnvScope(
                ("ASPNETCORE_ENVIRONMENT", "Testing"),
                ("ConnectionStrings__Default", connection),
                ("Database__MigrateOnStartup", "true"),
                ("Media__RootPath", media),
                ("CONTENT_IMPORT_DIR", contentDir),
                ("Seed__AdminEmail", null),
                ("Seed__AdminPassword", null)))
            {
                // Seed once (About still the previous draft, Contact edited by the owner before this import runs).
                // About is seeded with CRLF line endings (as it could be, depending on how the seeding code was
                // checked out when it first ran) to prove the comparison isn't tripped up by that.
                var aboutBodyCrlf = ContentSeeds.PreviousAboutBody.Replace("\r\n", "\n").Replace("\n", "\r\n");
                await using (var seedDb = new ShopDbContext(options))
                {
                    await seedDb.Database.MigrateAsync();
                    var now = DateTime.UtcNow;
                    seedDb.ContentPages.Add(ContentPage.Create(ContentSlugs.About, "دربارهٔ ما", aboutBodyCrlf, now));
                    seedDb.ContentPages.Add(ContentPage.Create(ContentSlugs.Contact, "درباره شد توسط مالک", "متنی که مالک فروشگاه خودش نوشته است.", now));
                    await seedDb.SaveChangesAsync();
                }

                Assert.Equal(0, await ImportInitialContentCommand.RunAsync(["--dry-run"]));

                await using (var db = new ShopDbContext(options))
                {
                    var about = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.About);
                    Assert.Equal(aboutBodyCrlf, about.Body); // untouched by the dry run
                    Assert.Equal(0, await db.BlogPosts.CountAsync());
                }

                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));

                await using (var db = new ShopDbContext(options))
                {
                    var about = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.About);
                    var contact = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.Contact);

                    // Still the previous seeded draft -> replaced with the real site text, marker kept.
                    Assert.NotEqual(ContentSeeds.PreviousAboutBody, about.Body);
                    Assert.Contains(ContentPage.DraftMarker, about.Body, StringComparison.Ordinal);

                    // Already edited by the owner -> left alone exactly as it was.
                    Assert.Equal("متنی که مالک فروشگاه خودش نوشته است.", contact.Body);

                    var posts = await db.BlogPosts.OrderBy(p => p.Slug).ToListAsync();
                    Assert.Equal(2, posts.Count);
                    Assert.All(posts, p => Assert.False(p.IsPublished));
                    Assert.Equal("متن آزمایشی A.", posts[0].Body);
                    Assert.NotNull(posts[0].CoverMediaId);
                    Assert.Null(posts[1].CoverMediaId);

                    Assert.Equal(1, await db.ContentAuditLogs.CountAsync());
                    Assert.Equal(2, await db.BlogAuditLogs.CountAsync());
                }

                // Re-run: idempotent (the page was already updated once, the posts already exist by slug).
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));
                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(2, await db.BlogPosts.CountAsync());
                    Assert.Equal(1, await db.ContentAuditLogs.CountAsync()); // no second update on re-run
                    Assert.Single(await db.SiteMedia.Where(m => m.Purpose == "banner").ToListAsync());
                    var about = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.About);
                    about.Apply(about.Title, ContentSeeds.ImportedAboutBodyV1, null, DateTime.UtcNow);
                    await db.SaveChangesAsync();
                }
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));
                await using (var db = new ShopDbContext(options))
                {
                    var about = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.About);
                    Assert.NotEqual(ContentSeeds.ImportedAboutBodyV1, about.Body);
                    Assert.Contains(ContentPage.DraftMarker, about.Body);
                    Assert.Equal(2, await db.ContentAuditLogs.CountAsync());
                }
            }
        }
        finally
        {
            Microsoft.Data.SqlClient.SqlConnection.ClearAllPools();
            await using var cleanup = new ShopDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
            Directory.Delete(contentDir, recursive: true);
            if (Directory.Exists(media))
            {
                Directory.Delete(media, recursive: true);
            }
        }
    }

    [Fact]
    public async Task TermsPage_StillOnThePreviousSeed_IsUpdated_AndKeepsTheDraftMarker()
    {
        var connection = ApiFixture.NewDatabaseConnectionString();
        var media = Path.Combine(Path.GetTempPath(), $"shop-content-import-media-{Guid.NewGuid():N}");
        var contentDir = WriteFixtureContent(ManifestTemplate);
        var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connection).Options;
        try
        {
            using (new EnvScope(
                ("ASPNETCORE_ENVIRONMENT", "Testing"),
                ("ConnectionStrings__Default", connection),
                ("Database__MigrateOnStartup", "true"),
                ("Media__RootPath", media),
                ("CONTENT_IMPORT_DIR", contentDir),
                ("Seed__AdminEmail", null),
                ("Seed__AdminPassword", null)))
            {
                await using (var seedDb = new ShopDbContext(options))
                {
                    await seedDb.Database.MigrateAsync();
                    seedDb.ContentPages.Add(ContentPage.Create(ContentSlugs.Terms, "شرایط و قوانین", ContentSeeds.PreviousTermsBody, DateTime.UtcNow));
                    await seedDb.SaveChangesAsync();
                }

                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));

                await using (var db = new ShopDbContext(options))
                {
                    var terms = await db.ContentPages.SingleAsync(p => p.Slug == ContentSlugs.Terms);
                    Assert.NotEqual(ContentSeeds.PreviousTermsBody, terms.Body);
                    Assert.Contains(ContentPage.DraftMarker, terms.Body, StringComparison.Ordinal);
                }

                // Re-run: idempotent (the page was already updated once).
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));
                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(1, await db.ContentAuditLogs.CountAsync(l => l.Slug == ContentSlugs.Terms));
                }
            }
        }
        finally
        {
            Microsoft.Data.SqlClient.SqlConnection.ClearAllPools();
            await using var cleanup = new ShopDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
            Directory.Delete(contentDir, recursive: true);
            if (Directory.Exists(media))
            {
                Directory.Delete(media, recursive: true);
            }
        }
    }

    [Fact]
    public async Task NeverTouchesPaymentFields()
    {
        var connection = ApiFixture.NewDatabaseConnectionString();
        var media = Path.Combine(Path.GetTempPath(), $"shop-content-import-media-{Guid.NewGuid():N}");
        var contentDir = WriteFixtureContent(ManifestTemplate);
        var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connection).Options;
        try
        {
            using (new EnvScope(
                ("ASPNETCORE_ENVIRONMENT", "Testing"),
                ("ConnectionStrings__Default", connection),
                ("Database__MigrateOnStartup", "true"),
                ("Media__RootPath", media),
                ("CONTENT_IMPORT_DIR", contentDir),
                ("Seed__AdminEmail", null),
                ("Seed__AdminPassword", null)))
            {
                // The dry run still seeds the first-start defaults (DatabaseInitializer runs before the dry-run check).
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync(["--dry-run"]));

                string cardNumberBefore, cardHolderBefore, bankNameBefore;
                bool cardToCardEnabledBefore;
                await using (var db = new ShopDbContext(options))
                {
                    var setting = await db.StoreSettings.SingleAsync();
                    cardNumberBefore = setting.CardNumber;
                    cardHolderBefore = setting.CardHolderName;
                    bankNameBefore = setting.BankName;
                    cardToCardEnabledBefore = setting.CardToCardEnabled;
                }

                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));

                await using (var db = new ShopDbContext(options))
                {
                    var setting = await db.StoreSettings.SingleAsync();
                    Assert.Equal(cardNumberBefore, setting.CardNumber);
                    Assert.Equal(cardHolderBefore, setting.CardHolderName);
                    Assert.Equal(bankNameBefore, setting.BankName);
                    Assert.Equal(cardToCardEnabledBefore, setting.CardToCardEnabled);
                    Assert.Equal("parsagallery2020", setting.InstagramHandle);
                }
            }
        }
        finally
        {
            Microsoft.Data.SqlClient.SqlConnection.ClearAllPools();
            await using var cleanup = new ShopDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
            Directory.Delete(contentDir, recursive: true);
            if (Directory.Exists(media))
            {
                Directory.Delete(media, recursive: true);
            }
        }
    }

    [Fact]
    public async Task Hero_DryRun_WritesNothing_ThenRealRun_FillsDraft_ThenRerun_ChangesNothing()
    {
        var connection = ApiFixture.NewDatabaseConnectionString();
        var media = Path.Combine(Path.GetTempPath(), $"shop-content-import-media-{Guid.NewGuid():N}");
        var contentDir = WriteFixtureContent(HeroManifestTemplate, "hero-1.webp", "hero-2.webp", "hero-3.webp");
        var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connection).Options;
        try
        {
            using (new EnvScope(
                ("ASPNETCORE_ENVIRONMENT", "Testing"),
                ("ConnectionStrings__Default", connection),
                ("Database__MigrateOnStartup", "true"),
                ("Media__RootPath", media),
                ("CONTENT_IMPORT_DIR", contentDir),
                ("Seed__AdminEmail", null),
                ("Seed__AdminPassword", null)))
            {
                // Seeds the first-start defaults (including the single placeholder Home hero slide) and the "chandeliers" category.
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync(["--dry-run"]));
                await using (var seedDb = new ShopDbContext(options))
                {
                    seedDb.Categories.Add(Category.Create("لوستر", "chandeliers", null, null, 10, true));
                    await seedDb.SaveChangesAsync();
                }

                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(0, await db.SiteConfigVersions.CountAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Draft));
                }

                // Dry run: no draft created.
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync(["--dry-run"]));
                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(0, await db.SiteConfigVersions.CountAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Draft));
                }

                // Real run: creates a draft with the 3 scraped slides; the published hero is untouched.
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));
                await using (var db = new ShopDbContext(options))
                {
                    var draft = await db.SiteConfigVersions.SingleAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Draft);
                    var home = (HomePayload)SiteJson.TryDeserialize(SiteKind.Home, draft.Payload)!;
                    var hero = (HeroData)home.Blocks.Single(b => b.Type == "hero").Data!;
                    Assert.Equal(["اسلاید یک", "اسلاید دو", "اسلاید سه"], hero.Slides.Select(s => s.Title));
                    Assert.Equal(6, hero.AutoplaySeconds);
                    Assert.All(hero.Slides, s => Assert.NotNull(s.MediaId));
                    Assert.Equal("/search", hero.Slides[0].Link);
                    Assert.Null(hero.Slides[0].Entity);
                    Assert.Equal("category", hero.Slides[1].Entity!.Type);
                    Assert.Null(hero.Slides[1].Link);
                    Assert.Equal("contentPage", hero.Slides[2].Entity!.Type);

                    var published = await db.SiteConfigVersions.SingleAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Published);
                    var publishedHero = (HeroData)((HomePayload)SiteJson.TryDeserialize(SiteKind.Home, published.Payload)!).Blocks.Single(b => b.Type == "hero").Data!;
                    Assert.Single(publishedHero.Slides); // the published config was never touched

                    Assert.Equal(3, await db.SiteMedia.CountAsync(m => m.Purpose == "hero"));
                    Assert.Equal(1, await db.SiteAuditLogs.CountAsync(l => l.Kind == SiteKind.Home));
                }

                // Re-run: idempotent (titles already match the imported slides).
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));
                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(1, await db.SiteConfigVersions.CountAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Draft));
                    Assert.Equal(3, await db.SiteMedia.CountAsync(m => m.Purpose == "hero")); // no duplicate upload
                    Assert.Equal(1, await db.SiteAuditLogs.CountAsync(l => l.Kind == SiteKind.Home)); // no second audit entry
                }
            }
        }
        finally
        {
            Microsoft.Data.SqlClient.SqlConnection.ClearAllPools();
            await using var cleanup = new ShopDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
            Directory.Delete(contentDir, recursive: true);
            if (Directory.Exists(media))
            {
                Directory.Delete(media, recursive: true);
            }
        }
    }

    [Fact]
    public async Task Hero_OwnerEditedPublishedHero_IsKept()
    {
        var connection = ApiFixture.NewDatabaseConnectionString();
        var media = Path.Combine(Path.GetTempPath(), $"shop-content-import-media-{Guid.NewGuid():N}");
        var contentDir = WriteFixtureContent(HeroManifestTemplate, "hero-1.webp", "hero-2.webp", "hero-3.webp");
        var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connection).Options;
        try
        {
            using (new EnvScope(
                ("ASPNETCORE_ENVIRONMENT", "Testing"),
                ("ConnectionStrings__Default", connection),
                ("Database__MigrateOnStartup", "true"),
                ("Media__RootPath", media),
                ("CONTENT_IMPORT_DIR", contentDir),
                ("Seed__AdminEmail", null),
                ("Seed__AdminPassword", null)))
            {
                Assert.Equal(0, await ImportInitialContentCommand.RunAsync(["--dry-run"])); // seeds the defaults

                await using (var db = new ShopDbContext(options))
                {
                    var published = await db.SiteConfigVersions.SingleAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Published);
                    var home = (HomePayload)SiteJson.TryDeserialize(SiteKind.Home, published.Payload)!;
                    var edited = home with
                    {
                        Blocks = home.Blocks.Select(b => b.Type == "hero"
                            ? b with { Data = new HeroData { AutoplaySeconds = 0, Slides = [new HeroSlide { Title = "عنوان دلخواه مالک", LinkLabel = "دکمه", Link = "/about" }] } }
                            : b).ToList(),
                    };
                    published.ReplacePayloadForConversion(SiteJson.Serialize(edited));
                    await db.SaveChangesAsync();
                }

                Assert.Equal(0, await ImportInitialContentCommand.RunAsync([]));

                await using (var db = new ShopDbContext(options))
                {
                    Assert.Equal(0, await db.SiteConfigVersions.CountAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Draft));
                    var published = await db.SiteConfigVersions.SingleAsync(v => v.Kind == SiteKind.Home && v.State == SiteState.Published);
                    var hero = (HeroData)((HomePayload)SiteJson.TryDeserialize(SiteKind.Home, published.Payload)!).Blocks.Single(b => b.Type == "hero").Data!;
                    Assert.Equal("عنوان دلخواه مالک", hero.Slides.Single().Title); // left exactly as the owner set it
                }
            }
        }
        finally
        {
            Microsoft.Data.SqlClient.SqlConnection.ClearAllPools();
            await using var cleanup = new ShopDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
            Directory.Delete(contentDir, recursive: true);
            if (Directory.Exists(media))
            {
                Directory.Delete(media, recursive: true);
            }
        }
    }
}
