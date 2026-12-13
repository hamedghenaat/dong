# Chrome Web Store — Submission Checklist

## 1. Build & package

```bash
npm install
npm run icons --workspace @snappdong/extension   # or replace src/assets/icon-*.png with real art
npm test && npm run typecheck                     # green before shipping
npm run build                                     # outputs apps/extension/dist
( cd apps/extension/dist && zip -r ../../../snappdong.zip . )   # manifest.json at zip root
```

Verify the zip has `manifest.json` at its root (not nested in a folder):
`unzip -l snappdong.zip | grep manifest.json` should show `manifest.json`, not
`dist/manifest.json`.

Bump the version in `apps/extension/package.json` before each upload — the store
rejects a re-upload of an already-published version.

## 2. Assets to prepare

- **Icons**: 16 / 32 / 48 / 128 px (placeholders are generated; supply real art).
- **Screenshots**: at least one 1280×800 (or 640×400) PNG/JPEG — e.g. the per-item
  invoice and the split view.
- **Optional**: 440×280 small promo tile.
- A **privacy policy URL** — host the contents of `PRIVACY.md` on a public page.

## 3. Developer account

- Register at the Chrome Web Store Developer Dashboard
  (https://chrome.google.com/webstore/devconsole) and pay the **one-time $5** fee.

## 4. Create the item & upload

- Click **New item**, upload `snappdong.zip`.
- **Listing**:
  - Name: `دَنگی دُنگ | Dangi Dong`
  - Summary (Farsi): «محاسبهٔ مبلغ نهایی هر آیتم و تقسیم صورتحساب در اسنپ‌فود».
  - Description: explain per-item final price, VAT-after-discount, coupon
    allocation, and people-splitting; emphasize local-only/no-backend privacy.
  - Category: **Shopping** (or Productivity). Language: **Persian (fa)**.
  - Add screenshots.

## 5. Privacy practices tab

- **Single purpose**: "Compute the final payable amount per item of a SnappFood
  basket/order and split it between people, entirely on-device."
- **Permission justifications**:
  - `storage` — save local-only preferences, people names, and split sessions.
  - `scripting` — inject the read-only content script into snappfood.ir after the
    user grants access.
  - `webRequest` — observe (read-only) the Authorization header of SnappFood's own
    `/mobile/` API requests so the token never passes through page JavaScript.
  - Host `https://snappfood.ir/*` — read the user's own basket/order to compute the
    invoice; requested optionally, on first use.
- **Data usage**: declare that **no** user data is collected, sold, or transferred
  off the device. Provide the privacy-policy URL.

## 6. Submit & publish

- Submit for review. MV3 + optional host permissions + no broad host access usually
  means a lighter review (a few hours to a few days).
- After approval, set visibility (Public / Unlisted) and, if desired, a staged
  percentage rollout.

## Automated deploy (GitHub Actions)

`.github/workflows/ci.yml` runs **test + build** on every branch/PR and, on the
**`prod`** branch, additionally **uploads & publishes** the zip to the Chrome Web
Store. Configure these repository **secrets** (Settings → Secrets and variables →
Actions) — ideally under a `production` environment:

- `CHROME_EXTENSION_ID` — the item id from the dashboard URL.
- `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET`, `CHROME_REFRESH_TOKEN` — OAuth
  credentials for the Chrome Web Store API.

To obtain the OAuth credentials: in Google Cloud, enable the **Chrome Web Store
API**, create an **OAuth client (Desktop app)**, then generate a refresh token
for the scope `https://www.googleapis.com/auth/chromewebstore` (e.g. with
`chrome-webstore-upload-keys`). The item must already exist (upload once manually
first). Push to `prod` to ship.

## Notes / known follow-ups before a wide launch

- Replace placeholder icons with final artwork.
- Confirm currency unit (Toman vs Rial) against live data and adjust the formatter
  in `packages/ui/src/formatters/money.ts` if needed.
- Validate the basket title enrichment and the pending-order path against a live
  account (the basket API omits product titles; the reorder API includes them).
