using System.Text.Json;
using System.Text.Json.Serialization;

namespace Shop.Domain.Site;

/// <summary>The closed sets of values the site configuration accepts (the validator and the storefront share these names).</summary>
public static class SiteValues
{
    public static readonly IReadOnlyList<string> Fonts = ["vazirmatn", "estedad", "shabnam", "sahel"];
    public static readonly IReadOnlyList<string> Radii = ["none", "sm", "md", "lg"];
    public static readonly IReadOnlyList<string> BlockTypes = ["hero", "categoryTiles", "productRow", "text", "banner", "features", "blogPosts"];

    /// <summary>The icon names the storefront's icon set (`lib/icons.ts`) actually draws.</summary>
    public static readonly IReadOnlyList<string> Icons =
    [
        "search", "cart", "user", "menu", "x", "heart", "star", "check", "alert", "info", "trash", "plus",
        "compare", "minus", "filter", "home", "phone", "mail", "truck", "refresh", "package", "image", "moon", "sun",
    ];
    public static readonly IReadOnlyList<string> ProductSources = ["newest", "bestSelling", "discounted", "category", "handpicked"];
    public static readonly IReadOnlyList<string> BannerHeights = ["sm", "md", "lg"];
    public static readonly IReadOnlyList<string> AnnouncementStyles = ["primary", "accent", "neutral"];
    public static readonly IReadOnlyList<string> MediaPurposes = ["logo", "favicon", "hero", "banner", "og"];

    /// <summary>How dark the gradient behind a hero slide's caption is, over the slide's own image.</summary>
    public static readonly IReadOnlyList<string> HeroOverlays = ["none", "light", "strong"];

    /// <summary>How the hero crossfades between slides.</summary>
    public static readonly IReadOnlyList<string> HeroTransitions = ["fade", "slide", "zoom"];

    /// <summary>
    /// How much the home page moves: "film" pins the hero to the scroll, "scenes" keeps the hero slider with the scroll scenes
    /// below it, "classic" is the slider and plain sections.
    /// </summary>
    public static readonly IReadOnlyList<string> HomeStyles = ["film", "scenes", "classic"];

    /// <summary>"auto" lets the row's source decide between a sideways slider and a grid.</summary>
    public static readonly IReadOnlyList<string> RowLayouts = ["auto", "slider", "grid"];

    public const int MaxBlocks = 22;

    /// <summary>What a link can point to besides a typed URL (the same names as the route table's target types).</summary>
    public static readonly IReadOnlyList<string> LinkEntityTypes = ["category", "product", "contentPage", "blogPost"];
}

/// <summary>
/// A link to an entity of the shop instead of a typed URL. It is stored as (type, id) and turned into the entity's CURRENT
/// path when the document is compiled, so a path change moves the link without a redirect hop; a deleted entity hides it.
/// </summary>
public sealed record LinkEntity
{
    public string Type { get; init; } = string.Empty;
    public int Id { get; init; }

    /// <summary>The target's name when the link was chosen, kept so the editor can still name it after the target is deleted. Never shown on the site.</summary>
    public string? Label { get; init; }
}

// ---- theme ----

public sealed record ThemeLogo
{
    public int MediaId { get; init; }
    public string Alt { get; init; } = string.Empty;
}

public sealed record ThemeFavicon
{
    public int MediaId { get; init; }
}

public sealed record ThemePayload
{
    public string Primary { get; init; } = string.Empty;
    public string Secondary { get; init; } = string.Empty;
    public string Accent { get; init; } = string.Empty;
    public string Background { get; init; } = string.Empty;
    public string Surface { get; init; } = string.Empty;
    public string Text { get; init; } = string.Empty;
    public string Success { get; init; } = string.Empty;
    public string Warning { get; init; } = string.Empty;
    public string Danger { get; init; } = string.Empty;
    public string Font { get; init; } = string.Empty;
    public string Radius { get; init; } = string.Empty;
    public ThemeLogo? Logo { get; init; }
    public ThemeFavicon? Favicon { get; init; }
}

// ---- home ----

public sealed record HeroSlide
{
    public int? MediaId { get; init; }
    /// <summary>Shown instead of <see cref="MediaId"/> under 768px; falls back to it when unset.</summary>
    public int? MobileMediaId { get; init; }
    public string Alt { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Text { get; init; } = string.Empty;
    public string LinkLabel { get; init; } = string.Empty;
    public string? Link { get; init; }
    public LinkEntity? Entity { get; init; }
    /// <summary>One of <see cref="SiteValues.HeroOverlays"/>; how dark the gradient behind the caption is.</summary>
    public string Overlay { get; init; } = "strong";
}

public sealed record HeroData
{
    public int AutoplaySeconds { get; init; }
    /// <summary>One of <see cref="SiteValues.HeroTransitions"/>; missing on a payload saved before H4 means "fade".</summary>
    public string Transition { get; init; } = "fade";
    /// <summary>With fewer than two usable slides, the storefront fills the rest from the catalog.</summary>
    public bool AutoFill { get; init; } = true;
    /// <summary>How many slides the hero shows at most, filled-in ones included (2..8).</summary>
    public int MaxSlides { get; init; } = 4;
    public List<HeroSlide> Slides { get; init; } = [];
}

public sealed record CategoryTileItem
{
    public int CategoryId { get; init; }
    public string? Label { get; init; }
    public int? MediaId { get; init; }
}

public sealed record CategoryTilesData
{
    public string Title { get; init; } = string.Empty;
    public List<CategoryTileItem> Items { get; init; } = [];
}

public sealed record ProductRowData
{
    public string Title { get; init; } = string.Empty;
    public string Source { get; init; } = string.Empty;
    public int? CategoryId { get; init; }
    public List<int> ProductIds { get; init; } = [];
    public int Limit { get; init; }
    public bool RequireImage { get; init; }
    /// <summary>One of <see cref="SiteValues.RowLayouts"/>.</summary>
    public string Layout { get; init; } = "auto";
    public string? Link { get; init; }
    public LinkEntity? Entity { get; init; }
    public DateTimeOffset? StartsAt { get; init; }
    public DateTimeOffset? EndsAt { get; init; }
}

public sealed record TextBlockData
{
    public string Heading { get; init; } = string.Empty;
    public string Body { get; init; } = string.Empty;
}

public sealed record BannerData
{
    public DateTimeOffset? StartsAt { get; init; }
    public DateTimeOffset? EndsAt { get; init; }
    public int MediaId { get; init; }
    public bool UseDefaultImage { get; init; }
    public string Alt { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Text { get; init; } = string.Empty;
    public string LinkLabel { get; init; } = string.Empty;
    public string? Link { get; init; }
    public LinkEntity? Entity { get; init; }
    public string Height { get; init; } = string.Empty;
}

public sealed record FeatureItem
{
    public string Icon { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Text { get; init; } = string.Empty;
}

public sealed record FeaturesData
{
    public List<FeatureItem> Items { get; init; } = [];
}

public sealed record BlogPostsData
{
    public int Count { get; init; }
    public string Title { get; init; } = string.Empty;
}

/// <summary>One block of the home page. <see cref="Data"/> is the typed record that matches <see cref="Type"/> (null for an unknown type).</summary>
public sealed record HomeBlock
{
    public Guid Id { get; init; }
    public string Type { get; init; } = string.Empty;
    public bool Enabled { get; init; } = true;
    public object? Data { get; init; }

    public static Type? DataTypeFor(string type) => type switch
    {
        "hero" => typeof(HeroData),
        "categoryTiles" => typeof(CategoryTilesData),
        "productRow" => typeof(ProductRowData),
        "text" => typeof(TextBlockData),
        "banner" => typeof(BannerData),
        "features" => typeof(FeaturesData),
        "blogPosts" => typeof(BlogPostsData),
        _ => null,
    };
}

public sealed record HomePayload
{
    public const int CurrentLayoutVersion = 1;
    public int LayoutVersion { get; init; }

    /// <summary>One of <see cref="SiteValues.HomeStyles"/>; null on a payload saved before the setting existed.</summary>
    public string? Style { get; init; }

    public List<HomeBlock> Blocks { get; init; } = [];

    /// <summary>The style to show. Without a saved one the page keeps what it did before: the film until the hero has photos of its own.</summary>
    public string EffectiveStyle() =>
        Style ?? (Blocks.FirstOrDefault(b => b.Enabled && b.Data is HeroData)?.Data is HeroData hero
            && (hero.Slides.Count > 4 || hero.Slides.Any(s => s.MediaId is > 0 || s.MobileMediaId is > 0)) ? "scenes" : "film");
}

// ---- chrome ----

public sealed record AnnouncementBar
{
    public DateTimeOffset? StartsAt { get; init; }
    public DateTimeOffset? EndsAt { get; init; }
    public bool Enabled { get; init; }
    public string Text { get; init; } = string.Empty;
    public string? Link { get; init; }
    public LinkEntity? Entity { get; init; }
    public string Style { get; init; } = "primary";
    public bool Dismissible { get; init; } = true;
}

public sealed record MenuChild
{
    public string Label { get; init; } = string.Empty;
    public string Link { get; init; } = string.Empty;
    public LinkEntity? Entity { get; init; }
}

public sealed record MenuItem
{
    public string Label { get; init; } = string.Empty;
    public string? Link { get; init; }
    public LinkEntity? Entity { get; init; }
    public bool AllCategories { get; init; }
    public List<MenuChild> Children { get; init; } = [];
}

public sealed record FooterLink
{
    public string Label { get; init; } = string.Empty;
    public string Link { get; init; } = string.Empty;
    public LinkEntity? Entity { get; init; }
}

public sealed record FooterColumn
{
    public string Title { get; init; } = string.Empty;
    public List<FooterLink> Links { get; init; } = [];
}

public sealed record FooterContent
{
    public string About { get; init; } = string.Empty;
    public List<FooterColumn> Columns { get; init; } = [];
}

/// <summary>Social links. Input may be a handle or a URL; what is stored is the normalized https URL (or null).</summary>
public sealed record SocialLinks
{
    public string? Telegram { get; init; }
    public string? Whatsapp { get; init; }
    public string? Aparat { get; init; }
    public string? Twitter { get; init; }
    public string? Pinterest { get; init; }
    public string? Youtube { get; init; }
    public string? Linkedin { get; init; }
}

public sealed record ChromePayload
{
    public AnnouncementBar Announcement { get; init; } = new();
    public List<MenuItem> HeaderMenu { get; init; } = [];
    public FooterContent Footer { get; init; } = new();
    public SocialLinks Social { get; init; } = new();
}

// ---- seo ----

public sealed record SeoPayload
{
    public string SiteName { get; init; } = string.Empty;
    public string TitleTemplate { get; init; } = string.Empty;
    public string HomeTitle { get; init; } = string.Empty;
    public string DefaultDescription { get; init; } = string.Empty;
    public int? DefaultOgMediaId { get; init; }

    /// <summary>The Google Search Console verification token (the content of the meta tag); empty = no tag.</summary>
    public string SearchConsoleToken { get; init; } = string.Empty;

    /// <summary>A GA4 measurement id (G-XXXXXXXX); empty = no analytics, nothing loaded.</summary>
    public string Ga4Id { get; init; } = string.Empty;
}

// ---- trust badges (identifiers only) ----

public sealed record EnamadBadge
{
    public string Id { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
}

public sealed record SamandehiBadge
{
    public string Id { get; init; } = string.Empty;
    public string VerifyCode { get; init; } = string.Empty;
    public string LogoCode { get; init; } = string.Empty;
}

public sealed record BadgesPayload
{
    public EnamadBadge? Enamad { get; init; }
    public SamandehiBadge? Samandehi { get; init; }
    public string? ProductWarranty { get; init; }
    public string? ProductInstallation { get; init; }
    public string? ProductSupport { get; init; }
    public string? ShippingEstimate { get; init; }
    public string? PickupInstructions { get; init; }
    public List<ProductAssuranceRule> ProductRules { get; init; } = [];
}

public sealed record ProductAssuranceRule
{
    public LinkEntity? Entity { get; init; }
    public string? ProductWarranty { get; init; }
    public string? ProductInstallation { get; init; }
    public string? ProductSupport { get; init; }
    public string? Path { get; init; }
}

// ---- JSON ----

/// <summary>Reads and writes the typed payloads. No dynamic JSON: every kind maps to one record.</summary>
public static class SiteJson
{
    public static readonly JsonSerializerOptions Options = CreateOptions();

    private static JsonSerializerOptions CreateOptions()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            WriteIndented = false,
            DefaultIgnoreCondition = JsonIgnoreCondition.Never,
        };
        options.Converters.Add(new HomeBlockConverter());
        return options;
    }

    public static Type PayloadType(SiteKind kind) => kind switch
    {
        SiteKind.Theme => typeof(ThemePayload),
        SiteKind.Home => typeof(HomePayload),
        SiteKind.Chrome => typeof(ChromePayload),
        SiteKind.Seo => typeof(SeoPayload),
        SiteKind.Badges => typeof(BadgesPayload),
        _ => throw new ArgumentOutOfRangeException(nameof(kind)),
    };

    public static string Serialize(object payload) => JsonSerializer.Serialize(payload, payload.GetType(), Options);

    /// <summary>The typed payload, or null when the JSON does not fit the record (wrong types, not an object).</summary>
    public static object? TryDeserialize(SiteKind kind, string json)
    {
        try
        {
            return JsonSerializer.Deserialize(json, PayloadType(kind), Options);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static object? TryDeserialize(SiteKind kind, JsonElement element) => TryDeserialize(kind, element.GetRawText());

    private sealed class HomeBlockConverter : JsonConverter<HomeBlock>
    {
        public override HomeBlock? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        {
            using var doc = JsonDocument.ParseValue(ref reader);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                throw new JsonException("A block must be an object.");
            }

            var id = Guid.Empty;
            if (root.TryGetProperty("id", out var idElement) && idElement.ValueKind == JsonValueKind.String)
            {
                Guid.TryParse(idElement.GetString(), out id);
            }

            var type = root.TryGetProperty("type", out var typeElement) && typeElement.ValueKind == JsonValueKind.String
                ? typeElement.GetString() ?? string.Empty
                : string.Empty;
            var enabled = !root.TryGetProperty("enabled", out var enabledElement) || enabledElement.ValueKind != JsonValueKind.False;

            object? data = null;
            if (HomeBlock.DataTypeFor(type) is { } dataType)
            {
                data = root.TryGetProperty("data", out var dataElement) && dataElement.ValueKind == JsonValueKind.Object
                    ? JsonSerializer.Deserialize(dataElement.GetRawText(), dataType, options)
                    : Activator.CreateInstance(dataType);
            }

            return new HomeBlock { Id = id, Type = type, Enabled = enabled, Data = data };
        }

        public override void Write(Utf8JsonWriter writer, HomeBlock value, JsonSerializerOptions options)
        {
            writer.WriteStartObject();
            writer.WriteString("id", value.Id);
            writer.WriteString("type", value.Type);
            writer.WriteBoolean("enabled", value.Enabled);
            writer.WritePropertyName("data");
            if (value.Data is null)
            {
                writer.WriteStartObject();
                writer.WriteEndObject();
            }
            else
            {
                JsonSerializer.Serialize(writer, value.Data, value.Data.GetType(), options);
            }

            writer.WriteEndObject();
        }
    }
}
