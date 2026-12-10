namespace Shop.Domain.Orders;

public enum OrderStatus
{
    /// <summary>Card-to-card order waiting for the transfer to be confirmed by an admin.</summary>
    AwaitingPayment = 0,

    /// <summary>Cash-on-delivery order waiting for an admin to confirm it.</summary>
    Pending = 1,
    Confirmed = 2,
    Shipped = 3,
    Delivered = 4,
    Cancelled = 5,
}

public enum PaymentStatus
{
    Unpaid = 0,
    Paid = 1,
}

public enum PaymentMethod
{
    CardToCard = 0,
    CashOnDelivery = 1,
}

/// <summary>How the customer gets the goods: sent to an address, or collected at the store (no address, no shipping fee).</summary>
public enum FulfillmentMethod
{
    Shipping = 0,
    Pickup = 1,
}

/// <summary>Where an order came from: the shop's own checkout, or an admin placing a phone order (G3).</summary>
public enum OrderSource
{
    Shop = 0,
    Admin = 1,
}
