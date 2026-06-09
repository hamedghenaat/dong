# Privacy Policy — Dangi Dong (دَنگی دُنگ)

_Last updated: 2026-06-05_

Dangi Dong is a privacy-first browser extension. It helps you understand the final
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
  snappfood.ir only), the extension reads your current basket / pending order using
  your existing SnappFood session **Bearer token**, which the page already sends on
  its own requests.
- That token is used **in memory only**, for the lifetime of the request, and is
  **never written to storage**. Requests are made with `credentials: 'omit'`, so no
  cookies are sent.
- All invoice calculation and splitting happens **locally in your browser**.

## What is stored locally (on your device only)

Using `chrome.storage.local`, and never leaving your device:

- your preferences (e.g. default split mode),
- people names you add for splitting,
- saved split sessions.

You can erase all of this at any time from the extension's **Options** page
("پاک‌کردن همهٔ داده‌های محلی").

## Permissions

- `storage` — to save the local-only data listed above.
- `scripting` — to inject the read-only content script into snappfood.ir after you
  grant access.
- Optional host access to `https://snappfood.ir/*` — requested only when you choose
  to use the extension, never all-sites access.

## Contact

For questions about this policy, open an issue in the project repository.
