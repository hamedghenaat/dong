# Privacy Policy — Dong

_Last updated: 2026-12-18_

Dong is a browser extension that calculates the final payable amount of each item
in a SnappFood basket or order and splits the bill between people. All invoice
calculations and bill splitting happen in your browser.

## Data Dong uses

- **Basket and order information.** Dong reads your current basket, pending orders,
  and past orders from SnappFood. It uses item names, quantities, prices, discounts,
  taxes, and fees to calculate the invoice and each person's share. If there is no
  server basket, Dong can estimate the invoice from SnappFood's cart in the
  site's local browser storage.
- **SnappFood authentication and request information.** After you grant site
  access, Dong observes SnappFood's own network requests to detect basket or order
  changes and obtain the session's authorization token. Dong keeps the token and
  associated request parameters in browser-session memory. The token is used
  only for authenticated HTTPS requests directly to `snappfood.ir`. Dong does not
  write the token to disk or send session cookies with its requests. Request
  parameters can include latitude and longitude supplied by SnappFood.
- **Delivery addresses and filters.** Opening the order-history filters retrieves
  your saved address choices from SnappFood. Dong keeps the choices in memory.
  If you apply filters, Dong sends the selected category, address identifier,
  and dates directly to SnappFood to retrieve matching orders.
- **Names, payment details and preferences.** Dong stores the names you enter for
  bill splitting, an optional card number you choose to include in share messages,
  preferences such as theme and default split mode, and any saved splits on your
  device using the browser's extension storage. The card number is used only to
  generate the local text or image you choose to share.

The current invoice view and applied filters can also be kept in browser-session
memory so you can reopen the popup where you left off. You can clear Dong's
local data from **Options** using **پاک‌کردن همهٔ داده‌های محلی**.

## Data sharing

Dong sends the requests described above directly to SnappFood to provide its
invoice and bill-splitting features. Dong has no developer-operated backend,
analytics, advertising trackers, or telemetry. Dong does not sell user data or
send it to the developer, advertisers, or data brokers. Dong does not use user
data for creditworthiness or lending.

When you choose to share a split, Dong prepares a text message or PNG in your
browser with the selected person's name and amounts. You can copy the text,
download the image, or hand either format to your device's share menu when
supported. You choose the app and recipient. Dong does not ask for access to
your contacts or messaging accounts.

## Browser permissions

- `activeTab` lets Dong check whether the current tab is on SnappFood when
  you open the extension.
- `scripting` lets Dong read the site's local cart when needed after you grant
  access to SnappFood.
- `storage` lets Dong keep preferences, people, and saved splits on your
  device and maintain the temporary data described above.
- `webRequest` lets Dong observe SnappFood's network requests to maintain
  the authenticated session and refresh the basket or order view.
- Optional host permission for `https://snappfood.ir/*` lets Dong read
  data from SnappFood after you grant access to the site.

## Contact

For privacy questions, leave a comment on the public GitHub Gist for this
policy. Please keep account information and order details out of public comments.
