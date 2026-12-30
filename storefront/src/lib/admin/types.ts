import type { FulfillmentMethod, OrderDto, OrderStatus, PaymentMethod, PaymentStatus } from '../store-types';

/** DTOs of `/api/v1/admin/*` (enums are camelCase strings). */

export interface PagedList<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface DashboardOrders {
  newOrders: number;
  transferReferenceWaiting: number;
  confirmedToShip: number;
  confirmedForPickup?: number;
  ordersToday: number;
}

export interface DashboardReports {
  todayRevenue: number;
  todayProfit: number;
  monthRevenue: number;
  monthProfit: number;
  monthOrdersWithoutCost: number;
  monthItemsWithoutCost: number;
  sparkline30d: number[];
  todayStartUtc?: string;
  monthStartUtc?: string;
}

export interface DashboardLowStock {
  count: number;
  threshold: number;
}

/** Each card is present only when the signed-in account holds its permission (docs/19 F2). */
export interface Dashboard {
  orders: DashboardOrders | null;
  reports: DashboardReports | null;
  pendingReviews: number | null;
  newConsultations?: number | null;
  lowStock: DashboardLowStock | null;
  draftProducts: number | null;
}

export interface AdminOrderListItem {
  id: number;
  number: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  fulfillmentMethod: FulfillmentMethod;
  /** "shop" (the customer's own checkout) or "admin" (a phone order placed from the admin panel, G3). */
  source: 'shop' | 'admin';
  fullName: string;
  mobile: string;
  total: number;
  createdAtUtc: string;
  hasTransferReference: boolean;
}

export interface AdminOrder {
  id: number;
  order: OrderDto;
  clientIp: string;
  /** "shop" (the customer's own checkout) or "admin" (a phone order placed from the admin panel, G3). */
  source: 'shop' | 'admin';
  statusLog: { from: OrderStatus | null; to: OrderStatus; adminUserId: string | null; atUtc: string }[];
}

export type DiscountType = 'percent' | 'fixed';

export interface AdminDiscountListItem {
  id: number;
  code: string;
  type: DiscountType;
  value: number;
  minSubtotal: number | null;
  usageLimit: number | null;
  usedCount: number;
  perMobileLimit: number;
  expiresAtUtc: string | null;
  isActive: boolean;
}

export interface AdminDiscount extends AdminDiscountListItem {
  createdAtUtc: string;
  rowVersion: string;
}

export interface DiscountAuditEntry {
  atUtc: string;
  action: string;
  adminUsername: string | null;
}

export type ProductStatus = 'draft' | 'published' | 'archived';

export interface AdminCategory {
  id: number;
  slug: string;
  name: string;
  parentId: number | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  cover?: { id: number; url: string; width: number; height: number } | null;
  filterCodes?: string[] | null;
}

export interface AdminBrand {
  id: number;
  slug: string;
  name: string;
  isActive: boolean;
}

export interface AdminAttribute {
  id: number;
  code: string;
  name: string;
  unit: string | null;
  type: 'option' | 'text';
  isFilterable: boolean;
  sortOrder?: number;
  options: { id: number; value: string; slug: string; sortOrder: number }[];
}

export interface AdminVariant {
  id: number;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  isActive: boolean;
  sortOrder: number;
  rowVersion: string;
  /** Every editable value except the stock, which sales change all day. */
  detailsVersion: string;
  /** What the item cost the store (whole Toman); admin-only, never sent to the storefront. Null until entered. */
  costPrice: number | null;
  lowStockThreshold?: number | null;
}

export interface AdminProduct {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  searchKeywords?: string | null;
  categoryId: number;
  brandId: number | null;
  status: ProductStatus;
  createdAtUtc: string;
  updatedAtUtc: string;
  variants: AdminVariant[];
  images: { id: number; url: string; alt: string; sortOrder: number }[];
  attributes: { attributeId: number; variantId: number | null; optionId: number | null; text: string | null }[];
  /** What the general form and the attribute form were loaded with (sent back when saving). */
  detailsVersion: string;
  attributesVersion: string;
}

export type ConsultationStatus = 'new' | 'contacted' | 'closed';
export interface AdminConsultation {
  id: number;
  fullName: string;
  mobile: string;
  details: string;
  status: ConsultationStatus;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  rowVersion: string;
}

export interface AdminProductListItem {
  id: number;
  slug: string;
  name: string;
  status: ProductStatus;
  category: string;
  brand: string | null;
  variantCount: number;
  minPrice: number | null;
  totalStock: number;
  viewCount: number;
  updatedAtUtc: string;
}

export interface StockHistoryEntry {
  id: number;
  atUtc: string;
  adminUsername: string | null;
  delta: number;
  stockAfter: number;
  reason: string | null;
  source: 'adjust' | 'edit';
}

export interface StoreSettings {
  shippingFlatFee: number;
  shippingRules?: string | null;
  freeShippingThreshold: number | null;
  cardToCardEnabled: boolean;
  cashOnDeliveryEnabled: boolean;
  cardNumber: string;
  cardHolderName: string;
  bankName: string;
  maxQuantityPerLine: number;
  storePhone: string;
  storeAddress: string;
  workingHours: string;
  instagramHandle: string;
  invoiceDetails?: string | null;
}

export interface AdminSettings {
  settings: StoreSettings;
  cardToCardOffered: boolean;
  updatedAtUtc: string;
  rowVersion: string;
}

export interface SettingsAuditEntry {
  id: number;
  atUtc: string;
  adminUsername: string | null;
  field: string;
  oldValue: string | null;
  newValue: string | null;
}

export interface AdminContentListItem {
  slug: string;
  title: string;
  isDraft: boolean;
  updatedAtUtc: string;
  updatedByUsername: string | null;
}

export interface AdminContentPage {
  id: number;
  slug: string;
  title: string;
  body: string;
  isDraft: boolean;
  updatedAtUtc: string;
  updatedByUsername: string | null;
  rowVersion: string;
}

export interface ContentAuditEntry {
  atUtc: string;
  adminUsername: string | null;
  titleChanged: boolean;
  bodyChanged: boolean;
}

export interface AdminBlogListItem {
  id: number;
  slug: string;
  title: string;
  isPublished: boolean;
  publishedAtUtc: string | null;
  updatedAtUtc: string;
  updatedByUsername: string | null;
}

export interface AdminBlogPost extends AdminBlogListItem {
  excerpt: string;
  body: string;
  rowVersion: string;
  merchandising?: {
    isCollection: boolean;
    cover: { id: number; url: string; width: number; height: number } | null;
    products: import('./site-types').LinkTarget[];
    categories: import('./site-types').LinkTarget[];
  };
}

export interface BlogAuditEntry {
  atUtc: string;
  action: string;
  adminUsername: string | null;
}

export interface AdminTranslation {
  id: number;
  key: string;
  culture: string;
  text: string;
  defaultText: string;
  isEdited: boolean;
  inUse: boolean;
  placeholders: string[];
  updatedAtUtc: string;
  updatedBy: string | null;
  rowVersion: string;
}

export interface TranslationArea {
  area: string;
  count: number;
  edited: number;
}

export interface TranslationAuditEntry {
  atUtc: string;
  adminUsername: string | null;
  oldText: string;
  newText: string;
}

/** An entity's current public path (with the version the form sends back) and the old paths that redirect to it. */
export interface RouteTarget {
  type: 'category' | 'product' | 'contentPage' | 'blogPost';
  id: number;
  path: string;
  rowVersion: string;
  oldPaths: { id: number; path: string; createdAtUtc: string }[];
}

/** One row of the redirects page: an old path (or the path of a deleted entity) and where it leads. */
export interface RedirectRow {
  id: number;
  path: string;
  targetType: string;
  targetId: number;
  targetName: string;
  currentPath: string | null;
  isGone: boolean;
  createdAtUtc: string;
}

export interface RouteAuditEntry {
  atUtc: string;
  targetType: string;
  targetId: number;
  targetName: string;
  action: string;
  oldPath: string | null;
  newPath: string | null;
  adminUsername: string | null;
}

export interface ReportsSummary {
  revenue: number;
  shippingCollected: number;
  costOfGoods: number;
  grossProfit: number;
  marginPercent: number;
  orderCount: number;
  averageOrderValue: number;
  ordersWithoutCost: number;
  itemsWithoutCost: number;
}

export interface ReportsDailyPoint {
  date: string;
  revenue: number;
  profit: number;
  orderCount: number;
}

export interface ReportsProduct {
  productId: number;
  productName: string;
  slug: string;
  revenue: number;
  profit: number;
}

export interface Reports {
  fromUtc: string;
  toUtc: string;
  summary: ReportsSummary;
  daily: ReportsDailyPoint[];
  topByRevenue: ReportsProduct[];
  topByProfit: ReportsProduct[];
}

export interface ReportsGroup {
  name: string;
  count: number;
  revenue: number;
}

/** GET /admin/reports/breakdown: weekdays start on Saturday, hours are Tehran time. */
export interface ReportsBreakdown {
  categories: ReportsGroup[];
  provinces: ReportsGroup[];
  weekdays: number[];
  hours: number[];
  statuses: ReportsGroup[];
  paymentMethods: ReportsGroup[];
  fulfillments: ReportsGroup[];
  sources: ReportsGroup[];
  discountCodes: { code: string; orderCount: number; discount: number; revenue: number }[];
  customers: { total: number; returning: number };
  unsoldProducts: { productId: number; productName: string; stock: number; value: number }[];
}
