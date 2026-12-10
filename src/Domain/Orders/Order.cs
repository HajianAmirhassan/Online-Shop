namespace Shop.Domain.Orders;

/// <summary>
/// A placed order. Lines and amounts are snapshots; status changes go through the methods below so the allowed
/// transitions live in one place. <see cref="RowVersion"/> makes two concurrent changes (e.g. cancel twice) fail.
/// </summary>
public sealed class Order
{
    public const int NameMaxLength = 100;
    public const int ProvinceMaxLength = 50;
    public const int CityMaxLength = 50;
    public const int AddressMaxLength = 500;
    public const int NoteMaxLength = 500;
    public const int TrackingMaxLength = 30;
    public const int TransferTimeMaxLength = 50;
    public const int ShipmentCarrierMaxLength = 100;
    public const int ShipmentTrackingNumberMaxLength = 64;
    public const int AccessTokenLength = 43;
    public const int ClientIpMaxLength = 45;

    private Order()
    {
        AccessToken = FullName = Mobile = Province = City = Address = PostalCode = ClientIp = string.Empty;
    }

    public int Id { get; private set; }

    /// <summary>Human-readable sequential number, assigned by the database sequence.</summary>
    public int Number { get; private set; }

    public string AccessToken { get; private set; }
    public Guid IdempotencyKey { get; private set; }
    public OrderStatus Status { get; private set; }
    public PaymentStatus PaymentStatus { get; private set; }
    public PaymentMethod PaymentMethod { get; private set; }

    /// <summary>Pickup orders have no address (the address columns are empty), no shipping fee and skip the Shipped step.</summary>
    public FulfillmentMethod FulfillmentMethod { get; private set; }

    public string FullName { get; private set; }
    public string Mobile { get; private set; }
    public string Province { get; private set; }
    public string City { get; private set; }
    public string Address { get; private set; }
    public string PostalCode { get; private set; }
    public string? Note { get; private set; }
    public string ClientIp { get; private set; }

    public long Subtotal { get; private set; }
    public long ShippingFee { get; private set; }

    /// <summary>Snapshot of the discount code applied at placement; never changes even if the code is later edited or deleted.</summary>
    public string? DiscountCode { get; private set; }

    public long DiscountAmount { get; private set; }
    public long Total { get; private set; }

    /// <summary>Card details shown to the customer, copied from the store settings when the order was placed (card-to-card only).</summary>
    public string? PaymentCardNumber { get; private set; }

    public string? PaymentCardHolder { get; private set; }
    public string? PaymentBankName { get; private set; }

    public string? TransferTracking { get; private set; }
    public string? TransferTime { get; private set; }
    public string? TransferCardLast4 { get; private set; }
    public string? ShipmentCarrier { get; private set; }
    public string? ShipmentTrackingNumber { get; private set; }

    /// <summary>Shop (the customer's own checkout) or Admin (a phone order placed from the admin panel, G3).</summary>
    public OrderSource Source { get; private set; }

    /// <summary>The admin who placed this order; null for a Shop-sourced order.</summary>
    public Guid? CreatedByAdminUserId { get; private set; }

    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    public List<OrderItem> Items { get; private set; } = [];
    public List<OrderStatusLog> StatusLog { get; private set; } = [];

    /// <summary>Statuses in which the order still counts against the per-mobile / per-IP unpaid limit.</summary>
    public static readonly OrderStatus[] UnpaidStatuses = [OrderStatus.AwaitingPayment, OrderStatus.Pending];

    public static Order Create(
        string accessToken, Guid idempotencyKey, PaymentMethod method,
        string fullName, string mobile, string province, string city, string address, string postalCode, string? note,
        string clientIp, long subtotal, long shippingFee, string? discountCode, long discountAmount,
        CardSnapshot? card, IEnumerable<OrderItem> items, DateTime utcNow,
        OrderSource source = OrderSource.Shop, Guid? createdByAdminUserId = null, FulfillmentMethod fulfillment = FulfillmentMethod.Shipping)
    {
        if (!Enum.IsDefined(method))
        {
            throw new ArgumentOutOfRangeException(nameof(method));
        }

        if (!Enum.IsDefined(fulfillment) || (fulfillment == FulfillmentMethod.Pickup && shippingFee != 0))
        {
            throw new ArgumentOutOfRangeException(nameof(fulfillment));
        }

        if (subtotal < 0 || shippingFee < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(subtotal));
        }

        if (discountAmount < 0 || discountAmount > subtotal)
        {
            throw new ArgumentOutOfRangeException(nameof(discountAmount));
        }

        if ((method == PaymentMethod.CardToCard) != (card is not null))
        {
            throw new ArgumentException("Card details are required for, and only for, card-to-card orders.", nameof(card));
        }

        var initial = method == PaymentMethod.CardToCard ? OrderStatus.AwaitingPayment : OrderStatus.Pending;
        var order = new Order
        {
            AccessToken = accessToken,
            IdempotencyKey = idempotencyKey,
            PaymentMethod = method,
            FulfillmentMethod = fulfillment,
            Status = initial,
            PaymentStatus = PaymentStatus.Unpaid,
            FullName = fullName,
            Mobile = mobile,
            Province = province,
            City = city,
            Address = address,
            PostalCode = postalCode,
            Note = string.IsNullOrWhiteSpace(note) ? null : note,
            ClientIp = clientIp,
            PaymentCardNumber = card?.CardNumber,
            PaymentCardHolder = card?.Holder,
            PaymentBankName = card?.Bank,
            Subtotal = subtotal,
            ShippingFee = shippingFee,
            DiscountCode = discountCode,
            DiscountAmount = discountAmount,
            Total = subtotal + shippingFee - discountAmount,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow,
            Source = source,
            CreatedByAdminUserId = createdByAdminUserId,
        };
        order.Items.AddRange(items);
        if (order.Items.Count == 0)
        {
            throw new ArgumentException("An order needs at least one line.", nameof(items));
        }

        order.StatusLog.Add(OrderStatusLog.Create(null, initial, createdByAdminUserId, utcNow));
        return order;
    }

    /// <summary>
    /// The admin confirms the money arrived. Card-to-card: allowed only while awaiting payment, and confirms the order.
    /// Cash on delivery: never automatic; allowed once the order is confirmed, shipped or delivered, and changes only the
    /// payment status.
    /// </summary>
    public bool TryConfirmPayment(Guid? adminUserId, DateTime utcNow)
    {
        if (PaymentMethod == PaymentMethod.CashOnDelivery)
        {
            if (PaymentStatus == PaymentStatus.Paid || Status is not (OrderStatus.Confirmed or OrderStatus.Shipped or OrderStatus.Delivered))
            {
                return false;
            }

            PaymentStatus = PaymentStatus.Paid;
            UpdatedAtUtc = utcNow;
            return true;
        }

        if (Status != OrderStatus.AwaitingPayment)
        {
            return false;
        }

        PaymentStatus = PaymentStatus.Paid;
        MoveTo(OrderStatus.Confirmed, adminUserId, utcNow);
        return true;
    }

    /// <summary>Pending → Confirmed → Shipped → Delivered; a pickup order goes Confirmed → Delivered (handed over at the store).</summary>
    public bool TryAdvance(OrderStatus target, Guid? adminUserId, DateTime utcNow)
    {
        var pickup = FulfillmentMethod == FulfillmentMethod.Pickup;
        var allowed = (Status, target) switch
        {
            (OrderStatus.Pending, OrderStatus.Confirmed) => true,
            (OrderStatus.Confirmed, OrderStatus.Shipped) => !pickup,
            (OrderStatus.Confirmed, OrderStatus.Delivered) => pickup,
            (OrderStatus.Shipped, OrderStatus.Delivered) => true,
            _ => false,
        };
        if (!allowed)
        {
            return false;
        }

        MoveTo(target, adminUserId, utcNow);
        return true;
    }

    /// <summary>Allowed until the order is shipped. The caller restores the stock in the same transaction.</summary>
    public bool TryCancel(Guid? adminUserId, DateTime utcNow)
    {
        if (Status is not (OrderStatus.AwaitingPayment or OrderStatus.Pending or OrderStatus.Confirmed))
        {
            return false;
        }

        MoveTo(OrderStatus.Cancelled, adminUserId, utcNow);
        return true;
    }

    /// <summary>The customer's transfer reference; may be replaced until the payment is confirmed.</summary>
    public bool TrySetTransferReference(string tracking, string time, string cardLast4, DateTime utcNow)
    {
        if (PaymentMethod != PaymentMethod.CardToCard || Status != OrderStatus.AwaitingPayment)
        {
            return false;
        }

        TransferTracking = tracking;
        TransferTime = time;
        TransferCardLast4 = cardLast4;
        UpdatedAtUtc = utcNow;
        return true;
    }

    public bool TrySetShipmentDetails(string carrier, string trackingNumber, DateTime utcNow)
    {
        if (FulfillmentMethod == FulfillmentMethod.Pickup || Status is not (OrderStatus.Shipped or OrderStatus.Delivered))
        {
            return false;
        }

        ShipmentCarrier = carrier;
        ShipmentTrackingNumber = trackingNumber;
        UpdatedAtUtc = utcNow;
        return true;
    }

    private void MoveTo(OrderStatus target, Guid? adminUserId, DateTime utcNow)
    {
        StatusLog.Add(OrderStatusLog.Create(Status, target, adminUserId, utcNow));
        Status = target;
        UpdatedAtUtc = utcNow;
    }
}

/// <summary>Card-to-card payment details frozen into the order, so later settings changes never alter an existing order.</summary>
public sealed record CardSnapshot(string CardNumber, string Holder, string Bank);

public sealed class OrderItem
{
    public const int ProductNameMaxLength = 200;
    public const int VariantLabelMaxLength = 300;

    private OrderItem()
    {
        ProductName = Sku = string.Empty;
    }

    public int Id { get; private set; }
    public int OrderId { get; private set; }
    public int VariantId { get; private set; }
    public string ProductName { get; private set; }
    public string? VariantLabel { get; private set; }
    public string Sku { get; private set; }
    public long UnitPrice { get; private set; }
    public int Quantity { get; private set; }

    /// <summary>What the item cost the store at the moment of this order (whole Toman); null when the variant had no
    /// cost price entered yet. Snapshotted so a later cost-price edit never changes a past order's reported margin.</summary>
    public long? UnitCost { get; private set; }

    public long LineTotal => UnitPrice * Quantity;

    public static OrderItem Create(int variantId, string productName, string? variantLabel, string sku, long unitPrice, int quantity, long? unitCost = null) => new()
    {
        VariantId = variantId,
        ProductName = productName.Length <= ProductNameMaxLength ? productName : productName[..ProductNameMaxLength],
        VariantLabel = variantLabel is { Length: > VariantLabelMaxLength } ? variantLabel[..VariantLabelMaxLength] : variantLabel,
        Sku = sku,
        UnitPrice = unitPrice,
        Quantity = quantity,
        UnitCost = unitCost,
    };
}

/// <summary>Who moved an order from one status to another, and when. <see cref="FromStatus"/> is null for creation.</summary>
public sealed class OrderStatusLog
{
    private OrderStatusLog()
    {
    }

    public int Id { get; private set; }
    public int OrderId { get; private set; }
    public OrderStatus? FromStatus { get; private set; }
    public OrderStatus ToStatus { get; private set; }
    public Guid? AdminUserId { get; private set; }
    public DateTime AtUtc { get; private set; }

    public static OrderStatusLog Create(OrderStatus? from, OrderStatus to, Guid? adminUserId, DateTime utcNow) =>
        new() { FromStatus = from, ToStatus = to, AdminUserId = adminUserId, AtUtc = utcNow };
}
