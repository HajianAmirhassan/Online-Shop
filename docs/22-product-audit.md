# 22. Product audit (2026-12-29)

Ranked findings of a full review: storefront and admin at 1440 px and 390 px, API, database at scale, tests. Baseline: 508 unit,
620 integration, 471 frontend and 38 browser tests passed; 0 axe violations on 32 pages at both widths; 0 known vulnerable packages.

## Fixed

| # | Finding | Workflow | Evidence | Effort / risk | Accepted when |
|---|---|---|---|---|---|
| P0-1 | A discount code at its usage limit sent the customer from checkout back to the cart for ever, with "the price changed" and the discount still shown | Checkout, phone order | Reproduced: three attempts, three redirects | S / medium (order placement) | The checkout names the reason, keeps the form, drops the code; the second submit places the order (`11-discounts.e2e.ts`) |
| P1-1 | A guest who lost the order link could not find the order; `/account` was a placeholder page | After purchase | No accounts and no SMS exist | S / low | `/account` lists the last five orders of this browser and can be cleared |
| P1-2 | Province and city were free text, and a misspelled city silently got the default shipping fee | Checkout, phone order | `lib/shipping.ts` matches the typed names | S / low | All 31 provinces and the cities with a rule are suggested; other text is still accepted |
| P1-3 | Changing a quantity needed typing and a second press | Cart | Screens | S / low | One press on − or +, with and without JavaScript |
| P1-4 | On a phone the order list started below seven stacked filters, product names wrapped to five lines, and the dashboard showed one card per row | Admin on a phone | Screens at 390 px | S / low | Two filters or cards per row; names keep a readable width |
| P2-1 | The order page said "order placed" for ever, showed no progress, an empty postal code, and no way to copy the card number | Order tracking | Screens | S / low | Progress steps, status heading, copy buttons |
| P2-2 | A product without a photo left a large hole, and page sections ran into each other | Product page | Screens | S / low | Placeholder fills the photo's place; sections are spaced |
| P2-3 | Every page change scrolled smoothly from the old position, showing the middle of the new page first | All pages | `scrollY` 873 px 100 ms after an order | S / low | The new page opens at its top |
| P2-4 | A search without results still showed empty filters and sorting | Search | Screens | S / low | Only the message and the categories are shown |
| P2-5 | Statuses in admin lists were all grey | Admin | Screens | S / low | Waiting, in progress, done and paid differ by colour as well as text |
| P2-7 | A sale while an admin edited a variant refused the admin's save, and simultaneous edits of a product or its attributes overwrote each other silently | Admin catalog | Reproduced with four failing tests | M / medium | A sale does not block a price edit and its stock is kept; a stale edit is a 409 with the typed values shown (`CatalogEditConflictTests`, `03-admin.e2e.ts`) |
| P2-8 | No bulk actions in the product list | Admin catalog | Screens | S / medium | The checked products of a page get one status in one step, all or nothing; an open product form cannot undo it (`03-admin.e2e.ts`). There is no audit entry: products have no audit log, and adding one needs a new table |
| P2-9 | On phones the order status and total were off screen to the side | Admin on a phone | Screens at 390 px | S / low | Number, customer and status come first, then payment and total |
| P2-6 | The sign-in throttle kept every typed name in memory for good | Admin sign-in | `LoginThrottle` never removed a key | S / low | Names without a recent attempt are dropped (`LoginThrottleTests`) |
| P3-3 | Every press of − or + in the cart lost the keyboard focus, because the page redirected to itself | Cart | Traced in the browser | S / low | Focus stays on the pressed button, also at the limits (`02-checkout.e2e.ts`) |
| P3-1 | A preview-cookie test failed at random, because its tampering sometimes changed nothing | CI | Seen once in this review | S / none | The test always changes the value |
| P3-2 | "Best selling" sorting added up the orders once per product: about 250 to 380 ms uncached with 3,000 products and 5,000 orders | Lists, home page row | Timed on an isolated database | S / low | About 85 ms uncached on the same data (250 ms before in the same run); the order of products is unchanged (`CatalogRowSortTests`). No index or migration |

## Open

None.

## Checked and not a problem

- Lighthouse reports 3.9 s for the home page's largest paint. With the network and CPU really slowed down the hero image paints at 1.1 s; the figure comes from Lighthouse's simulation.
- A product view does not disturb an admin's edit: views do not touch a concurrency token.
- Dashboard, reports and catalog queries stay under 0.4 s with 3,000 products and 5,000 orders.
