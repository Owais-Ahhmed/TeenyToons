# Restaurant customer storefront

Angular 22, TypeScript, Tailwind CSS and GSAP. Standalone feature components, typed HttpClient services, signals for state, reactive checkout/OTP forms, and an Express server for privileged business lookup.

## Run

Use Node 24.22.1 (`.nvmrc`). System Node 22.13.0 is too old for Angular 22.

```sh
npm ci
npm start
npm run check
npm test
npm run build
npm run serve:ssr:restaurant-storefront
```

Development: http://localhost:4200 . Production preview: http://localhost:4000 . Deploy the Node server; the static browser folder alone does not provide the business and location proxies.

The ignored local `.env` contains the supplied development login. For another machine copy `.env.example` and set `POS_AUTH_USERNAME`, `POS_AUTH_PASSWORD`, and production `STOREFRONT_ALLOWED_HOSTS`. Keep credentials in deployment secrets; never Angular environment files. Login tokens stay in server memory and are never returned to the browser.

## Client configuration and branding

Change `shortCode` in `src/app/config/business.config.ts`. Current business: TGH, The Green House. Gateway: `src/environments/environment.ts`.

The business lookup supplies the logo for the header and footer. Relative logo paths resolve against the gateway origin. A fixed-purpose, size-limited logo proxy makes API-hosted images available for browser palette extraction. Missing/invalid logos fall back to the business short code and name; no unrelated client logo is shown.

The logo's dominant colors supply primary, dark, accent and surface defaults. Bright primary colors are darkened to keep white button text readable. No usable logo colors means the configured default theme remains.

**Custom client styling:** edit `src/styles/client-overrides.css`, loaded after the main styles. You can override tokens or use ordinary component selectors:

```css
:root[data-business-code='TGH'] {
  --client-brand-primary: #23513b;
  --client-brand-font: 'Segoe UI', sans-serif;
}
```

The business code attribute is set on the document root. `--client-brand-dark`, `--client-brand-accent` and `--client-brand-surface` override other palette colors. Client values take priority over automatic colors. `src/styles/theme.css` selects the base stylesheet; `tgh.css`, `amg.css`, and `ember.css` demonstrate separate client files. Hero images remain CSS variables (`--hero-image-1` through `--hero-image-3`); restaurant photos are temporary Unsplash imagery. Product images come from the catalog API.

## Business, delivery and pickup

The server queries `businessService/Business/GetBusinessByShortCode?code=TGH`. It returns only public business fields and its own branches. Optional city enrichment is filtered by business ID because the location-list endpoint currently returns other businesses too.

Delivery loads the available-areas API first and resolves the chosen deliveryAreaId before catalog/cart requests. The mapped branch and fee are authoritative. Pickup lists the public business branches.

Delivery opens a Leaflet/OpenStreetMap map. Customers can choose their city and area directly and save without pin confirmation. Browser geolocation is requested only on a button click. Confirming a map pin looks up city/locality through Photon. Unconfirmed manual addresses store null coordinates rather than pretending the city-center marker is an exact customer location. Selection is stored per business in sessionStorage and prefills checkout.

Saving an area refreshes the selected branch's catalog. Empty catalog responses have an explicit message and a Refresh menu action. The updated TGH API returned 91 products during verification. Products must be published/synced for its business and location in the backend; sample products are never substituted into live carts.

Pickup shows only the selected business's public branches. The customer chooses a branch, browses its catalog, adds products, and checks out with name/mobile plus optional email and notes. Payment is currently Pay at pickup, with zero delivery charges.

**Order type contract:** place-order sends `orderType: "Pickup"` or `orderType: "Delivery"` as defined in the updated enum. Pickup uses its cart branch and sends contact details and notes only, omitting delivery address, area, city, area ID and delivery charges. Delivery sends its mapped area ID and customer address; the backend determines charges.

## API contracts and remaining integrations

- Ecommerce prefix: `/apigateway/ecommerceService/`.
- Catalog envelopes: `{products:[...]}`, `{categories:[...]}`, `{product:{...}}`.
- Cart envelope: `{cart:{...}}`; `subTotal` is normalized internally. Guest tokens are scoped by business and branch in localStorage. Customer sessions use sessionStorage. Tokens never appear in URLs or logs.
- Prices/totals come from the backend. Item mutations refresh the authoritative cart.
- Order placement accepts a direct order object or `{order:{...}}` and requires an orderNumber before displaying success. Ambiguous failures block immediate retries to reduce duplicate-order risk.
- Delivery fees come from the selected area mapping. Checkout sends deliveryAreaId and omits client area, city and deliveryCharges. Pickup sends the explicit Pickup order type and omits delivery fields.
- OTP/history responses still need live confirmation. No SMS or production order was submitted during verification.
- Cart quantity editing, restaurant modifiers and per-item instructions need API support. No unsupported fields are sent.

## Maps and motion

Photon is user-triggered with bounded caching, timeout and approximately one external request per second per server process. Configure `GEOCODER_BASE_URL` for a dedicated/self-hosted service at production scale. Multiple replicas need a shared limiter/cache. Public demo terms: https://github.com/komoot/photon#demo-server . Map tiles retain attribution and follow https://operations.osmfoundation.org/policies/tiles/ . Production geolocation requires HTTPS.

The hero slider uses GSAP crossfades and text entrances, with arrows, dots, keyboard control and pause/play. Autoplay pauses while hovered, focused, hidden, or an ordering dialog is open. Shared button feedback, dropdown entrances, product/section reveals, conditional field/status entrances, and dialog/cart drawer transitions respect reduced motion. A successful add triggers a basketball-like thumbnail arc into Cart with a restrained landing bounce. Missing product images use an initial. Failed requests never trigger a success flight.

## Verification

Production build and TypeScript checks pass. Fifteen automated tests cover login regression, mapped checkout, branch mismatch, tracking payloads, and branding.

Browser checks cover TGH business/logo loading, API-mapped delivery branch resolution, city/area save without a confirmed pin, catalog refresh/empty state, pickup branch isolation, dropdown search/keyboard/Escape, slider controls, prior live-cart add/remove and animation cleanup. Real pickup submission and OTP remain UAT tasks; no live order was placed.

## Updated customer APIs

The updated guide and OpenAPI schema are integrated for customer features. The guide spells the host `grocer-pos-api.retale.tech`; that hostname did not resolve. The verified gateway remains `https://grocery-pos-api.retale.tech/apigateway`, with `/ecommerceService/` replacing `/api/`.

- `EcommerceDeliveryArea/available-areas`: cities and delivery areas come from the backend; local map centers do not define coverage. The selector shows returned branch and fee.
- `EcommerceDeliveryArea/resolve-branch`: resolution precedes catalog and cart creation. Old saved addresses without deliveryAreaId must be selected again.
- Delivery checkout sends cartId, deliveryAreaId, contact fields, deliveryAddress and notes. The backend determines fees, area and city. Branch mismatch is rejected locally too.
- `EcommerceCatalog/popular-products`: a dedicated section appears when public popular items exist. Optional popular failure does not block the catalog.
- `EcommerceOrderTracking/get-status`: order number and checkout mobile are required. Track order is available from the header/footer and after confirmation.
- Delivery mapping management, order status management, dashboard analytics, popular flags and catalog sync remain outside this customer storefront. No management writes were performed.

The server login helper is `src/server/business-auth.ts`. A regression test covers the former unconditional error that blocked both delivery and pickup loading. Username admingh remains in the ignored `.env`.

## QA tests

Run `npm test`, `npm run check`, `npm run build`, and `npm audit`.
The client integration suite uses mocked HTTP calls, including checkout success/failure and duplicate submission tests; it does not place live orders or send OTPs.
For HTTP server smoke tests, start the local server, set `STOREFRONT_TEST_URL` to `http://localhost:4000`, and run `node --test tests/server-smoke.test.mjs`. Without this environment variable those six smoke tests skip.
See `output/QA-REPORT.md` for the latest manual coverage and remaining end-to-end checks.

## Product variant selection

Updated 30 October 2026 against the supplied Ecommerce Order Fulfillment Frontend Integration guide and OpenAPI schema.

Product details provide hasVariants and variants beside the master product. Each option has its own ecommerceProductId, productVariantId, name, sellingPrice, availability and quantity limit. The storefront requires selection for variant products and sends only the selected ecommerceProductId and quantity. Plain products use the master catalog ID. Backend cart prices remain authoritative even when they differ from the displayed catalog price. No client price is submitted or used to reject a backend price refresh.

The old privileged Product Service variant proxy is removed. Cart increments preserve the existing line's ecommerceProductId. Product cards display From when the catalog exposes hasVariants.

The supplied files conflict on checkout enums: the guide says numeric 0/1, while OpenAPI explicitly declares Delivery/Pickup strings. Checkout retains the schema's string enum; confirm serialization with the deployed backend before a real order UAT. The existing gateway host remains configured because the guide uses a different host spelling. No live order has been placed for this update.

Tracking includes RiderAssigned for delivery, pickup Processing/Ready, rider and dispatch/completion details when supplied, and StopTrackingOrder on close/switch when an orderId is available. Closing the connection remains the fallback when no orderId is supplied.

The backoffice lifecycle endpoints in the guide belong to an admin application; this repository remains the customer storefront.


## Order tracking

Order tracking uses SignalR with HTTP LongPolling only. WebSocket transport is explicitly excluded. Initial status and manual refresh use REST; subsequent updates arrive through OrderTrackingUpdated. Automatic reconnect rejoins TrackOrder. Closing tracking stops the hub connection and unsubscribes when orderId is available. There is no periodic REST refresh timer.
