namespace Shop.Domain.Catalog;

public sealed class ShopActivity
{
    public long Id { get; set; }
    public required string Kind { get; init; }
    public string? SearchTerm { get; init; }
    public DateTime AtUtc { get; init; }
}
