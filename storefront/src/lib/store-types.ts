/** DTOs of `/api/v1/store/*` (see docs/07-checkout-design.md). Enums arrive as camelCase strings. */

export interface CartLineDto {
  variantId: number;
  productName: string;
  productSlug: string;
  /** The product's current public path. */
  productPath: string;
  variantLabel: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  maxQuantity: number;
  lineTotal: number;
  available: boolean;
  notice: 'unavailable' | 'quantity_exceeds' | 'price_changed' | null;
  previousPrice: number | null;
}

export interface CartDiscountDto {
  code: string;
  amount: number;
  /** Set, with amount 0, when the applied code is no longer usable (expired, deactivated, or under its minimum). */
  reason: string | null;
}

export interface CartDto {
  lines: CartLineDto[];
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  freeShippingThreshold: number | null;
  hasBlockingIssue: boolean;
  paymentMethods: { cardToCard: boolean; cashOnDelivery: boolean };
  discount: CartDiscountDto | null;
  shippingRules?: ShippingRule[] | null;
}

export interface ShippingRule { province: string; city: string; fee: number; estimate: string }

export interface CartMutationDto {
  newToken: string | null;
  cart: CartDto;
  clamped: boolean;
}

export type PaymentMethod = 'cardToCard' | 'cashOnDelivery';
export type FulfillmentMethod = 'shipping' | 'pickup';
export type OrderStatus ='awaitingPayment' | 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';

export interface PlacedOrderDto {
  accessToken: string;
  number: number;
  replayed: boolean;
}

export interface OrderDto {
  number: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  fulfillmentMethod: FulfillmentMethod;
  createdAtUtc: string;
  fullName: string;
  mobile: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  note: string | null;
  lines: { productName: string; variantLabel: string | null; sku: string; unitPrice: number; quantity: number; lineTotal: number }[];
  subtotal: number;
  shippingFee: number;
  discountCode: string | null;
  discountAmount: number;
  total: number;
  paymentInstructions: { cardNumber: string; holderName: string; bankName: string; amount: number } | null;
  transferReference: { tracking: string; time: string; cardLast4: string } | null;
  shipment: { carrier: string; trackingNumber: string } | null;
}

export interface ShortageLine {
  variantId: number;
  productName: string;
  variantLabel: string | null;
  requested: number;
  available: number;
}

/** RFC 7807 problem from the API, reduced to what the UI uses. */
export interface Problem {
  status: number;
  code: string | null;
  detail: string | null;
  errors: Record<string, string[]> | null;
  lines: ShortageLine[] | null;
}
