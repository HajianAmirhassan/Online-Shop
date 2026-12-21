namespace Shop.Domain.Customers;

public enum ConsultationStatus
{
    New,
    Contacted,
    Closed,
}

public sealed class ConsultationRequest
{
    public const int NameMaxLength = 100;
    public const int DetailsMaxLength = 1000;

    public int Id { get; set; }
    public required string FullName { get; init; }
    public required string Mobile { get; init; }
    public required string Details { get; init; }
    public DateTime CreatedAtUtc { get; init; }
    public ConsultationStatus Status { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public Guid? UpdatedByUserId { get; set; }
    public byte[] RowVersion { get; set; } = [];
}
