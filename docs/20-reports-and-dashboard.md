# 20. Cost price, reports and dashboard (F2)

## 1. Cost price (docs/06 companion)

`ProductVariant.CostPrice` (nullable, whole Toman, ≥ 0) is admin-only: never in `VariantDto` or any other
public catalog DTO, JSON-LD or sitemap (`CostPriceTests` proves it). Editable on the variant form with
`Catalog.Update`. The CSV/Excel transfer (docs/16) carries it as `cost_price`, right after `compare_at_price`;
unlike every other column, an **empty cell means "no change"**, not "clear it" — cost price is often entered
gradually, not for every row at once. An out-of-range value is a per-row error, same as `price`.

`OrderItem.UnitCost` snapshots the variant's cost price at the moment the order is placed, so a later cost-price
edit never changes what an already-placed order reports (`StoreOrderTests` proves it).

## 2. Reports (`/admin/reports`, permission `Reports.View`)

Counted orders: **Confirmed, Shipped, Delivered** only — a cancelled or still-pending/awaiting-payment order
never counts. All day boundaries are Tehran-local (UTC+03:30, fixed — Iran has had no DST since 2022):
`Shop.Domain.Common.TehranTime` on the server, `storefront/src/lib/admin/tehran.ts` (mirrored, unit-tested) on
the client, which converts the admin's chosen preset or custom range into a `[fromUtc, toUtc)` pair before
calling the API.

### Metric definitions

| Metric | Definition |
|---|---|
| Revenue | Σ `Order.Subtotal − Order.DiscountAmount` of counted orders in the period (docs/21). |
| Shipping collected | Σ `Order.ShippingFee` of counted orders. Shown separately, not part of revenue or profit. |
| Cost of goods | Σ `UnitCost × Quantity` over order lines **whose variant had a cost price at order time**. A line with none is **skipped entirely**, never treated as a zero cost. |
| Gross profit | Over the lines **with a known cost** only: their item totals − their share of the order's discount − Cost of goods. Lines without a cost add nothing, so the card equals the sum of the daily chart. |
| Margin % | Gross profit ÷ the net revenue of those same lines × 100 (0 when there are none). |
| Order count | Count of counted orders. |
| Average order value | Σ `Order.Total` (items + shipping) ÷ order count. |
| Orders/items without cost | How many counted orders/lines had no cost price — shown as a banner, so "no cost data" is never silently read as "zero cost, 100% margin". |

Daily series (for the two charts) buckets counted orders by their Tehran-local calendar day; a day's `profit`
only sums lines with a known cost, same rule as the summary. Top-10 tables aggregate by the variant's **current**
product (a variant's `ProductId` never changes — `OnDelete(Restrict)` on `OrderItem.VariantId` — so historical
lines always resolve to a real product), summed over the whole period, not per day.

`ReportsDailyPointDto.Date` is a date-only `DateTime` (`Kind.Unspecified`), so it serializes as
`"2026-11-18T00:00:00"` — no `Z`. The admin page must not assume it is a bare `yyyy-MM-dd` and append a time:
it slices the first 10 characters before building a Jalali-date string (`ReportsCharts.tsx`), otherwise the
concatenation produces an invalid double-`T` string and the page 500s once `daily` is non-empty (found by the
e2e suite once the throwaway stack had real orders in range, 2026-11-18).

### Worked example (from `ReportsTests.Summary_DailySeries_AndTop10_MatchAHandComputedWorkedExample`)

One Tehran day, two counted orders (a third left pending, a fourth cancelled — neither counts):

| | Order 1 | Order 2 |
|---|---|---|
| Line | 2× variant A (cost ۵۰,۰۰۰) | 1× variant B (no cost price) |
| Revenue | 200,000 | 80,000 |
| Shipping | 50,000 | 50,000 |
| Cost of goods | 100,000 | — (skipped, not 0) |

Revenue = 200,000 + 80,000 = **280,000**. Shipping collected = 50,000 + 50,000 = **100,000**. Cost of goods =
100,000 (order 2's line is skipped) = **100,000**. Gross profit = 200,000 − 100,000 = **100,000** (order 1 only).
Margin % = 100,000 ÷ 200,000 × 100 = **50%**. Order count = **2**. Average order value = ((200,000+50,000) +
(80,000+50,000)) ÷ 2 = **190,000**. Orders without cost = **1** (order 2); items without cost = **1**.
Top by revenue: product A (200,000), then B (80,000). Top by profit: product A (100,000), then B (**0**, not
negative, not guessed — it simply has no cost-known line).

A day-boundary test (`ADayBoundaryOrder_IsBucketedByTehranMidnight_NotUtcMidnight`) places one order at 20:29
UTC and another at 20:31 UTC the same UTC calendar day, and confirms they land in two different Tehran days
(Tehran midnight is 20:30 UTC) — proving the bucketing uses Tehran time, not server/UTC time.

### Page

Period presets (7/30/90 days) or a custom Tehran-local date range of at most 366 days. A range that cannot be shown
(end before start, too long, not a date) shows the last 7 days with a message instead of the error page. One filter
row scopes the whole page:

| Section | Content | Source |
|---|---|---|
| Headline numbers | Revenue, gross profit, orders, average order, margin, each with its change against the period of the same length just before it; customers, cost of goods, shipping | `GET /admin/reports`, called for both periods |
| Sales trend | Revenue and profit lines; order-count columns; every placed order by status (the only place cancelled and pending orders count) | same, and `breakdown` |
| What and where | Top ten products by revenue and by profit, sales by category and by province (eight largest, the rest added up as "others") | same |
| When | Orders by weekday (from Saturday) and by hour, Tehran time | `breakdown` |
| How | Funnel from product view to order, payment / delivery / place of order / new and returning customers, discount codes, searches without results | `breakdown`, `activity` |
| Stock | Top ten in-stock products without a sale in the period, by stock × price; a product created during the period is left out | `breakdown` |

`GET /admin/reports/breakdown?from=&to=` (`Reports.View`, same range rule) is separate from `GET /admin/reports`,
because the dashboard calls the latter up to three times and needs none of these groups. A returning customer is a mobile number
with a counted order before the period. Category revenue is before order discounts, like the product lists. Pickup
orders have no province.

Charts (`src/app/admin/_components/TimeChart.tsx`, `Bars.tsx`; no chart library):

- Rendered on the server and complete without JavaScript. Hover, touch and the arrow keys add a tooltip; after a tap it stays until the next tap elsewhere.
- Profit and margin show a change only when both periods have items with a cost price.
- The API sends only days that have orders. `reportBuckets` (`src/lib/admin/report.ts`) fills the others with zero, so a
  line never runs across days without sales, and groups periods over 45 days by week.
- Colors are `--chart-1` and `--chart-2` in `tokens.css`, checked for color blindness and contrast in both themes.
- Line and column charts have their numbers in a table under them; every bar row carries its number as text.

## 3. Dashboard (`/admin`)

Redesigned to be **field-level permission-aware**: `GET /admin/dashboard` itself needs only a signed-in staff
account (the same "at least one permission" rule `/admin/me` already used) — each card is independently `null`
in the response unless the caller holds that card's permission, so an account never receives (and the page never
renders) a number it has no permission to see:

| Card | Permission | Data |
|---|---|---|
| Orders (new / awaiting-confirmation / to-ship / today) | `Orders.View` | counts, same as before F2 |
| Latest five orders | `Orders.View` | first page of `GET /admin/orders` |
| Revenue and profit (today, this month) + a 30-day revenue chart | `Reports.View` | reuses `IReportsService` for today's and the month-to-date range; a note says how many of the month's orders the profit leaves out for lack of a cost price |
| Pending reviews | `Reviews.View` | count |
| Low-stock variants | `Catalog.View` | count + the configured threshold (3) |
| Draft products | `Catalog.View` | count |

Quick actions (new product, view orders, product transfer) are shown only alongside the card whose permission
they need. A discount-codes quick action is deferred to F3, once that feature exists.
