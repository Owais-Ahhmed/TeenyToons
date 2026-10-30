# Storefront QA report

Tested on 29 October 2026 against the local production build and the connected TGH public APIs.

## Result

- 31 unit and mocked client-integration tests passed.
- 6 HTTP server smoke tests passed against the final build.
- TypeScript check and production build passed after fixes.
- npm dependency audit: zero known vulnerabilities after compatible updates to Angular build tooling and Vite.
- Browser checks completed in the in-app Chromium browser, including 320, 390 and 768 pixel viewport overrides and the default desktop viewport. No horizontal page overflow was found at these sizes. Overrides were reset afterward.

## Automated coverage

The tests cover logo palette extraction, server login failure handling, Delivery/Pickup order types, absence of pickup delivery fields, delivery-area/cart branch mismatch, invalid fees, order confirmation parsing, REST/SignalR update parsing, guest/customer request headers, scoped private order history, backend cart subtotal normalization, phone format, whitespace name validation, email validation, optional browser storage failures, cart totals including decimal fees, duplicate submission, explicit rejection versus uncertain failure, and catalog outages.

Server smoke checks cover the initial branding gate, rejection of unrelated business codes, image-proxy path/size validation, malformed coordinates, absence of environment/Git configuration leakage, and sanitized malformed-JSON responses. These are targeted checks, not a penetration test.

## Browser checks

- Correct TGH colors and all three business-product hero images loaded.
- 91 products and 12 category banners loaded through the selected delivery branch.
- Keyboard delivery-area selection and save worked.
- Empty search and matching search produced the correct results.
- Product detail quantity stopped at the maximum of 10.
- Cart add, quantity increment, suggested-product add, remove, persistence across reload, and totals worked.
- Mobile cart Checkout remained visible while scrolling.
- Delivery checkout showed subtotal plus the mapped delivery charge.
- Pickup checkout showed the selected branch, Pay at pickup and zero delivery fee, without delivery address fields.
- Invalid mobile numbers were rejected in checkout, OTP sign-in and tracking. No OTP message was sent.
- Escape closed the dialog; controls had accessible names, and product images had alt attributes. This is a basic accessibility check, not a complete WCAG certification.
- No console errors were observed in the final browser checks.

## Public API and image checks

The latest public read checks returned The Green House, 91 products, 12 categories and 2 delivery areas. Unauthenticated private order history returned HTTP 401. SignalR negotiation returned HTTP 200; real order subscription/push was not exercised.

A 480-pixel product thumbnail was 15,370 bytes, with a first local request of 1,220 ms and a cached request of 6 ms. These are local sample measurements, not a load-test or Core Web Vitals score.

## Issues found and fixed

1. Blocked browser storage interrupted cart initialization. Optional persistence now falls back to in-memory state.
2. Currency formatting rounded away decimal backend fees. Amounts now display up to two decimal places.
3. Whitespace-only customer names and delivery addresses passed required validation. They are now rejected.
4. Malformed JSON exposed an Express stack trace. The server now returns a generic bounded JSON error without stack details.
5. My Orders had no visible mobile entry point. A footer action is now available.
6. Muted product text had weak contrast. Its colors were darkened.
7. Two development-tool dependency advisories were resolved with compatible updates; final audit is clean.

## Still requires controlled end-to-end testing

- Real OTP delivery, correct/incorrect OTP verification, expiry and authenticated history with a genuine customer session.
- Real Delivery and Pickup order submission, backend monetary confirmation, POS receipt/processing, and status changes through to completion.
- Live SignalR updates and reconnect behavior with an actual order.
- Physical devices and other browser engines, including iOS Safari; screen-reader testing; full automated accessibility audit.
- Geolocation permission handling on actual devices, slow/offline networks, concurrency/load testing and deployment configuration.

No real order or OTP was submitted. Test cart products were removed and the final test cart was empty.

## Re-run

Run `npm test`, `npm run check`, `npm run build`, and `npm audit`. The six server smoke tests skip by default; run with `STOREFRONT_TEST_URL=http://localhost:4000` set while the local server is running. Client integration tests use a mocked HttpClient and never contact the order/OTP services.
