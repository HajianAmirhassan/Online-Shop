using Shop.Domain.Common;
using Shop.Domain.Site;

namespace Shop.Domain.Catalog;

/// <summary>
/// Catalog category. At most two levels: a category with a parent must not have children of its own
/// (enforced by the admin service, which can see the whole tree).
/// </summary>
public sealed class Category
{
    public const int NameMaxLength = 100;
    public const int DescriptionMaxLength = 2000;
    public const int IntroMaxLength = 20_000;

    private Category()
    {
        Name = Slug = string.Empty;
    }

    public int Id { get; private set; }
    public int? ParentId { get; private set; }
    public string Name { get; private set; }
    public string Slug { get; private set; }
    public string? Description { get; private set; }
    public int SortOrder { get; private set; }
    public bool IsActive { get; private set; }
    public DateTime? UpdatedAtUtc { get; private set; }
    public int? CoverMediaId { get; private set; }
    public string? FilterCodes { get; private set; }
    public SiteMedia? CoverMedia { get; private set; }

    /// <summary>A buying guide in Markdown, shown below the product grid of the category's clean URL (rendered safely by the storefront).</summary>
    public string? IntroMarkdown { get; private set; }

    public void SetIntro(string? markdown) => IntroMarkdown = string.IsNullOrWhiteSpace(markdown) ? null : markdown.Trim();

    public void Touch(DateTime utcNow) => UpdatedAtUtc = utcNow;

    public void SetFilterCodes(string? codes) => FilterCodes = codes;

    public void SetCover(SiteMedia? cover)
    {
        CoverMedia = cover;
        CoverMediaId = cover?.Id;
    }

    public static Category Create(string name, string slug, int? parentId, string? description, int sortOrder, bool isActive)
    {
        var category = new Category { Slug = Catalog.Slug.Require(slug, nameof(slug)) };
        category.Update(name, parentId, description, sortOrder, isActive);
        return category;
    }

    public void Update(string name, int? parentId, string? description, int sortOrder, bool isActive)
    {
        Name = CatalogText.RequireName(name, NameMaxLength, nameof(name));
        ParentId = parentId;
        Description = CatalogText.OptionalDescription(description, DescriptionMaxLength, nameof(description));
        SortOrder = sortOrder;
        IsActive = isActive;
    }
}

internal static class CatalogText
{
    public static string RequireName(string? value, int maxLength, string paramName)
    {
        var normalized = PersianText.Normalize(value);
        return normalized.Length > 0 && normalized.Length <= maxLength
            ? normalized
            : throw new ArgumentException($"A name of 1-{maxLength} characters is required.", paramName);
    }

    public static string? OptionalDescription(string? value, int maxLength, string paramName)
    {
        var normalized = PersianText.NormalizeLetters(value);
        if (normalized.Length > maxLength)
        {
            throw new ArgumentException($"Must be at most {maxLength} characters.", paramName);
        }

        return normalized.Length == 0 ? null : normalized;
    }
}
