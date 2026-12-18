using SlugRules = Shop.Domain.Catalog.Slug;
using Shop.Domain.Common;

namespace Shop.Domain.Blog;

/// <summary>
/// One blog article: a Persian title and excerpt, a Markdown body (rendered safely by the storefront; raw HTML is never
/// rendered) and an English immutable slug for the URL. Only published posts are public.
/// </summary>
public sealed class BlogPost
{
    public const int TitleMaxLength = 150;
    public const int ExcerptMaxLength = 300;
    public const int BodyMaxLength = 100_000;

    private BlogPost()
    {
        Slug = Title = Excerpt = Body = string.Empty;
    }

    public int Id { get; private set; }
    public string Slug { get; private set; }
    public string Title { get; private set; }
    public string Excerpt { get; private set; }
    public string Body { get; private set; }
    public bool IsPublished { get; private set; }
    public bool IsCollection { get; private set; }
    public int? CoverMediaId { get; private set; }
    public List<int> RelatedProductIds { get; private set; } = [];
    public List<int> RelatedCategoryIds { get; private set; } = [];

    /// <summary>When the post first went public; kept when it is unpublished and published again.</summary>
    public DateTime? PublishedAtUtc { get; private set; }

    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    public DateTime? ListingUpdatedAtUtc { get; private set; }
    public Guid? UpdatedByUserId { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    public static BlogPost Create(string slug, string title, string excerpt, string body, bool publish, Guid? userId, DateTime utcNow)
    {
        var post = new BlogPost { Slug = SlugRules.Require(slug, nameof(slug)), CreatedAtUtc = utcNow };
        post.Apply(title, excerpt, body, publish, userId, utcNow);
        return post;
    }

    public void Apply(string title, string excerpt, string body, bool publish, Guid? userId, DateTime utcNow)
    {
        var newTitle = PersianText.Normalize(title);
        var newExcerpt = PersianText.Normalize(excerpt);
        if (publish && (!IsPublished || Title != newTitle || Excerpt != newExcerpt))
        {
            ListingUpdatedAtUtc = utcNow;
        }

        Title = newTitle;
        Excerpt = newExcerpt;
        Body = PersianText.NormalizeLetters(body);
        if (publish && !IsPublished)
        {
            PublishedAtUtc ??= utcNow;
        }

        IsPublished = publish;
        UpdatedAtUtc = utcNow;
        UpdatedByUserId = userId;
    }

    public void SetMerchandising(bool collection, int? coverMediaId, IReadOnlyList<int> products, IReadOnlyList<int> categories, DateTime utcNow)
    {
        IsCollection = collection;
        CoverMediaId = coverMediaId;
        RelatedProductIds = products.ToList();
        RelatedCategoryIds = categories.ToList();
        UpdatedAtUtc = utcNow;
        if (IsPublished) ListingUpdatedAtUtc = utcNow;
    }

    /// <summary>Empty when valid, otherwise field → Persian message. <paramref name="slug"/> is checked only when given (create).</summary>
    public static Dictionary<string, string[]> Validate(string? slug, string? title, string? excerpt, string? body)
    {
        var errors = new Dictionary<string, string[]>();
        if (slug is not null && !SlugRules.IsValid(slug))
        {
            errors["slug"] = [Msg.Of("api.validation.blog-slug", ("max", SlugRules.MaxLength))];
        }

        var t = PersianText.Normalize(title);
        if (t.Length is < 2 or > TitleMaxLength)
        {
            errors["title"] = [Msg.Of("api.validation.blog-title-length", ("max", TitleMaxLength))];
        }

        var e = PersianText.Normalize(excerpt);
        if (e.Length is 0 or > ExcerptMaxLength)
        {
            errors["excerpt"] = [Msg.Of("api.validation.blog-excerpt-required", ("max", ExcerptMaxLength))];
        }

        var b = PersianText.NormalizeLetters(body);
        if (b.Length == 0 || b.Length > BodyMaxLength)
        {
            errors["body"] = [Msg.Of("api.validation.blog-body-required", ("max", BodyMaxLength))];
        }

        return errors;
    }
}

/// <summary>Who did what to which post and when (the content itself is not copied).</summary>
public sealed class BlogAuditLog
{
    public const string Created = "created";
    public const string Updated = "updated";
    public const string Published = "published";
    public const string Unpublished = "unpublished";
    public const string Deleted = "deleted";

    private BlogAuditLog()
    {
        Slug = Action = string.Empty;
    }

    public int Id { get; private set; }
    public string Slug { get; private set; }
    public string Action { get; private set; }
    public Guid? AdminUserId { get; private set; }
    public DateTime AtUtc { get; private set; }

    public static BlogAuditLog Create(string slug, string action, Guid? adminUserId, DateTime utcNow) => new()
    {
        Slug = slug,
        Action = action,
        AdminUserId = adminUserId,
        AtUtc = utcNow,
    };
}
