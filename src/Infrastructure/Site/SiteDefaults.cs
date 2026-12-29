using Shop.Domain.Routing;
using Shop.Domain.Site;

namespace Shop.Infrastructure.Site;

/// <summary>
/// The built-in site configuration: what the seed publishes the first time and what the compiler falls back to when a kind has
/// no usable version. Business facts come from the shop's previous site (docs/10 §12); anything not found there is left empty.
/// </summary>
public static class SiteDefaults
{
    public const string ShopName = "قصر روشنایی";

    public const string PromisesMarkdown = """
        - **ضمانت کیفیت:** ضمانت حداقل یک‌ساله و ۳ سال خدمات پس از فروش.
        - **نصب رایگان:** در شهرهایی که شعبه داریم.
        - **ارسال رایگان:** برای سفارش‌های بالای ۳ میلیون تومان در شهرهای دارای شعبه.
        """;

    public static ThemePayload Theme(int? logoMediaId = null, int? faviconMediaId = null) => new()
    {
        Primary = "#4a1d5c",
        Secondary = "#7a3b94",
        Accent = "#f4b740",
        Background = "#ffffff",
        Surface = "#f7f3ee",
        Text = "#211827",
        Success = "#1b7f3b",
        Warning = "#8a5a00",
        Danger = "#b3261e",
        Font = "vazirmatn",
        Radius = "md",
        Logo = logoMediaId is { } logo ? new ThemeLogo { MediaId = logo, Alt = ShopName } : null,
        Favicon = faviconMediaId is { } favicon ? new ThemeFavicon { MediaId = favicon } : null,
    };

    public static SeoPayload Seo() => new()
    {
        SiteName = ShopName,
        TitleTemplate = "%s | قصر روشنایی",
        HomeTitle = "فروشگاه قصر روشنایی – لوستر و لوازم روشنایی",
        DefaultDescription = "گالری قصر روشنایی از سال ۱۳۸۵ پیشرو در واردات لوسترهای مدرن و کلاسیک؛ ضمانت واقعی و خدمات پس از فروش.",
        DefaultOgMediaId = null,
    };

    /// <summary>
    /// <paramref name="aboutContentPageId"/>/<paramref name="contactContentPageId"/>: the seeded about/contact content pages'
    /// ids, so the menu links to them as entity references (hidden while they are still draft) instead of a typed "/about"
    /// URL. Left out (the ids are not known yet, e.g. the <see cref="ForKind"/> fallback), the item falls back to the typed URL.
    /// </summary>
    public static ChromePayload Chrome(int? aboutContentPageId = null, int? contactContentPageId = null) => new()
    {
        Announcement = new AnnouncementBar { Enabled = false, Text = string.Empty, Link = null, Style = "primary", Dismissible = true },
        HeaderMenu =
        [
            new MenuItem { Label = "خانه", Link = "/" },
            // AllCategories: every category becomes a header menu of its own here, so this item's own label never renders.
            new MenuItem { Label = "دسته‌بندی‌ها", Link = "/", AllCategories = true },
            aboutContentPageId is { } aboutId
                ? new MenuItem { Label = "درباره ما", Entity = new LinkEntity { Type = RouteTargetTypes.ContentPage, Id = aboutId } }
                : new MenuItem { Label = "درباره ما", Link = "/about" },
            contactContentPageId is { } contactId
                ? new MenuItem { Label = "تماس", Entity = new LinkEntity { Type = RouteTargetTypes.ContentPage, Id = contactId } }
                : new MenuItem { Label = "تماس", Link = "/contact" },
        ],
        Footer = new FooterContent { About = "گالری قصر روشنایی؛ از سال ۱۳۸۵ پیشرو در واردات لوسترهای مدرن و کلاسیک.", Columns = [] },
        Social = new SocialLinks
        {
            Twitter = "https://x.com/e_ghasr",
            Pinterest = "https://www.pinterest.com/ghasr_e_roushanaei",
            Aparat = "https://www.aparat.com/ghasr_e_roushanaei",
        },
    };

    public static BadgesPayload Badges() => new();

    /// <summary>Hero (text only until the owner uploads images), newest products, the top-level categories (when there are at least two) and the promises.</summary>
    public static HomePayload Home(IReadOnlyList<int> topCategoryIds)
    {
        var blocks = new List<HomeBlock>
        {
            new()
            {
                Id = Guid.NewGuid(), Type = "hero", Enabled = true,
                Data = new HeroData
                {
                    AutoplaySeconds = 6,
                    Slides = [new HeroSlide { Title = "ترکیبی از کلاسیک و مدرن", Text = "شکوه و زیبایی با لوسترها قصر روشنایی", LinkLabel = "مشاهده محصولات", Link = "/search" }],
                },
            },
            new() { Id = Guid.NewGuid(), Type = "productRow", Enabled = true, Data = new ProductRowData { Title = "پرفروش‌ترین محصولات", Source = "bestSelling", Limit = 12 } },
            new() { Id = Guid.NewGuid(), Type = "productRow", Enabled = true, Data = new ProductRowData { Title = "بیشترین تخفیف‌ها", Source = "discounted", Limit = 12 } },
            new() { Id = Guid.NewGuid(), Type = "productRow", Enabled = true, Data = new ProductRowData { Title = "جدیدترین محصولات", Source = "newest", Limit = 8 } },
            new()
            {
                Id = Guid.NewGuid(), Type = "features", Enabled = true,
                Data = new FeaturesData
                {
                    Items =
                    [
                        new FeatureItem { Icon = "check", Title = "۱ سال ضمانت واقعی", Text = "بدون شرط و بی‌دردسر" },
                        new FeatureItem { Icon = "package", Title = "نصب رایگان", Text = "توسط تیم مجرب ما" },
                        new FeatureItem { Icon = "truck", Title = "ارسال رایگان", Text = "سفارش‌های بالای ۳ میلیون تومان" },
                        new FeatureItem { Icon = "star", Title = "از سال ۱۳۸۵", Text = "اعتماد هزاران مشتری" },
                    ],
                },
            },
        };

        if (topCategoryIds.Count >= 2)
        {
            blocks.Add(new HomeBlock
            {
                Id = Guid.NewGuid(), Type = "categoryTiles", Enabled = true,
                Data = new CategoryTilesData { Items = topCategoryIds.Take(12).Select(id => new CategoryTileItem { CategoryId = id }).ToList() },
            });
        }

        blocks.Add(new HomeBlock
        {
            Id = Guid.NewGuid(), Type = "text", Enabled = true,
            Data = new TextBlockData { Heading = "چرا قصر روشنایی؟", Body = PromisesMarkdown },
        });
        blocks.Add(new HomeBlock { Id = Guid.NewGuid(), Type = "blogPosts", Enabled = true, Data = new BlogPostsData { Count = 4 } });
        return UpgradeHomeLayout(new HomePayload { Blocks = blocks });
    }

    /// <summary>Make the old storefront's implicit order and sections explicit in legacy documents.</summary>
    public static HomePayload UpgradeHomeLayout(HomePayload home)
    {
        if (home.LayoutVersion >= HomePayload.CurrentLayoutVersion)
        {
            return home;
        }

        var blocks = home.Blocks.OrderBy(block => block.Type switch
        {
            "hero" => 0,
            "categoryTiles" => 1,
            "text" or "features" => 2,
            _ => 3,
        }).ToList();
        var collection = blocks.FindLastIndex(block => block.Enabled && block.Type == "categoryTiles");
        if (collection >= 0)
        {
            blocks.InsertRange(collection + 1,
            [
                new HomeBlock
                {
                    Id = new Guid("35880dcb-2051-45f1-b653-11f24ed53c7a"), Type = "productRow",
                    Data = new ProductRowData { Title = "محصولات منتخب", Source = "newest", Limit = 4, RequireImage = true, Link = "/search" },
                },
                new HomeBlock
                {
                    Id = new Guid("df15a00f-ef39-426a-b829-83e01d276902"), Type = "banner",
                    Data = new BannerData
                    {
                        UseDefaultImage = true, Height = "lg", Alt = "لوستر کریستالی در فضای نشیمن کلاسیک",
                        Title = "یک نور، یک حال‌وهوای تازه",
                        Text = "نور مناسب، فقط فضا را روشن نمی‌کند؛ به بافت‌ها، رنگ‌ها و لحظه‌های خانه جان می‌دهد. مجموعه‌ها را ببینید و روشنایی متناسب با فضای خود را پیدا کنید.",
                        Link = "/search", LinkLabel = "کشف مجموعه‌ها",
                    },
                },
            ]);
        }

        return home with { LayoutVersion = HomePayload.CurrentLayoutVersion, Blocks = blocks };
    }

    public static object ForKind(SiteKind kind) => kind switch
    {
        SiteKind.Theme => Theme(),
        SiteKind.Home => Home([]),
        SiteKind.Chrome => Chrome(),
        SiteKind.Seo => Seo(),
        SiteKind.Badges => Badges(),
        _ => throw new ArgumentOutOfRangeException(nameof(kind)),
    };
}
