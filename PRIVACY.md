# Privacy Policy — Dong

_Last updated: 2026-12-15_

Dong is a privacy-first browser extension. It helps you understand the final
payable amount of each item in your SnappFood (snappfood.ir) basket or pending
order and split it between people.

## What we do NOT do

- We do **not** operate any server or backend. There is nowhere for your data to be
  sent.
- We do **not** collect, transmit, sell, or share any personal data.
- We do **not** use analytics, tracking, or telemetry of any kind.
- We do **not** store your SnappFood login token or session cookies.

## How it works

- When you are on snappfood.ir and open the extension (after granting access for
  snappfood.ir only), the extension's background worker reads your SnappFood session
  **Bearer token** from the browser's own network requests (via `chrome.webRequest`,
  observe-only, non-blocking). It is **kept in memory only**, per tab, and **never
  written to disk or passed through page JavaScript**.
- Using that token, the extension reads your current basket / pending order with
  `credentials: 'omit'` (no cookies). It reads this data only through its own GET
  requests to snappfood.ir. When SnappFood's page updates your basket or order, the
  worker makes one such GET to refresh the toolbar badge. It no longer copies response
  data out of the page.
- If SnappFood has no server basket yet, the local-basket estimate is computed from
  the page's own localStorage (your frontend cart). It is labelled as an estimate.
- All invoice calculation and splitting happens **locally in your browser**.

Opening previous-order filters reads your saved address choices from SnappFood. Dong keeps the choices in memory. When you apply filters, it sends the selected category, address identifier and dates to SnappFood to retrieve matching orders. The current view and applied filters can be restored during the browser session.

## What is stored locally (on your device only)

Using `chrome.storage.local`, and never leaving your device:

- your preferences (e.g. default split mode and theme),
- people names you add for splitting,
- saved split sessions.

You can erase all of this at any time from the extension's **Options** page
("پاک‌کردن همهٔ داده‌های محلی").

## Permissions

- `storage` — to save the local-only data listed above.
- `scripting` — to inject the read-only content script into snappfood.ir after you
  grant access.
- `webRequest` — to observe (read-only) the Authorization header of SnappFood's own
  `/mobile/` API requests so the token never passes through page JavaScript.
- Optional host access to `https://snappfood.ir/*` — requested only when you choose
  to use the extension, never all-sites access.

## Contact

For questions about this policy, open an issue in the project repository.
