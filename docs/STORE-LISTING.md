# Chrome Web Store — Submission Checklist

## 1. Build & package

```bash
npm ci
npm run lint && npm run format:check && npm run typecheck
npm test && node --test .github/scripts/publish.test.mjs
npm run package
node .github/scripts/check-zip.mjs
```

The version comes from `apps/extension/package.json`. Use a higher version for each new upload and keep `package-lock.json` in sync.

## 2. Assets to prepare

- **Icons**: 16 / 32 / 48 / 128 px, generated from the popup’s watermelon logo.
- **Screenshots**: at least one 1280×800 (or 640×400) PNG/JPEG — e.g. the per-item
  invoice and the split view. `docs/dong-sharing-flow.png` presents the person-first
  assignment flow and the share-ready settlement view, including the optional local
  card-number field.
- **Optional**: 440×280 small promo tile.
- A **privacy policy URL** — host the contents of `PRIVACY.md` on a public page.

## 3. Developer account

Use the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) with two-step verification enabled.

## 4. Create the item & upload

- Click **New item**, upload `dong.zip`.
- **Listing**:
  - Name: `Dong`
  - Summary (Farsi): «محاسبهٔ مبلغ نهایی هر آیتم و تقسیم صورتحساب در اسنپ‌فود».
  - Description: explain per-item final price, VAT-after-discount, coupon
    allocation, and people-splitting; emphasize local-only/no-backend privacy.
  - Category: **Shopping** (or Productivity). Language: **Persian (fa)**.
  - Add screenshots.

## 5. Privacy practices tab

- **Single purpose**: "Compute the final payable amount per item of a SnappFood
  basket/order and split it between people, entirely on-device."
- **Permission justifications**:
  - `storage` — save local-only preferences, people names, optional card number,
    and split sessions.
  - `scripting` — inject the read-only content script into snappfood.ir after the
    user grants access.
  - `webRequest` — observe (read-only) the Authorization header of SnappFood's own
    `/mobile/` API requests so the token never passes through page JavaScript.
  - Host `https://snappfood.ir/*` — read the user's own basket/order to compute the
    invoice; requested optionally, on first use.
- **Data usage**: declare that **no** user data is collected, sold, or transferred
  off the device. Provide the privacy-policy URL.

## 6. First submission

Complete the store listing, privacy disclosures and distribution settings in the dashboard. Submit the first uploaded ZIP there for review. Google requires a dashboard upload to create an item. If you already uploaded 1.0.0, use a higher version for the next production upload.

## Automated updates

The [workflow](../.github/workflows/ci.yml) runs checks on pushes to `main` and `prod`, pull requests and manual runs. It installs from the lockfile, checks lint, formatting and types, runs application and release tests, and validates the built ZIP. Download `dong-extension` from the workflow run to get `dong.zip`.

Only a push to `prod` submits the verified artifact for Chrome Web Store review. The workflow uses the [Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/using-api). Google publishes after approval. Check publication status in the dashboard. Manual runs, tags and pull requests cannot submit.

### One-time configuration

1. Enable the [Chrome Web Store API](https://console.cloud.google.com/apis/library/chromewebstore.googleapis.com) in Google Cloud. Configure OAuth and follow [Google’s guide](https://developer.chrome.com/docs/webstore/using-api) to obtain an OAuth client ID, client secret and offline refresh token with the `https://www.googleapis.com/auth/chromewebstore` scope. Authorize the account with publishing access. Use a production OAuth consent configuration for long-lived automation.
2. In GitHub, restrict the `production` environment to the `prod` branch. Set the two environment variables below using the publisher ID and extension ID from the Web Store dashboard. The ID from an unpacked local copy is different.
3. Set the three environment secrets using the interactive prompts. Keep tokens out of files in the repository, shell history, chat and workflow logs.

```bash
gh variable set CHROME_PUBLISHER_ID --env production --body 'YOUR_PUBLISHER_ID'
gh variable set CHROME_EXTENSION_ID --env production --body 'YOUR_EXTENSION_ID'
gh secret set CHROME_CLIENT_ID --env production
gh secret set CHROME_CLIENT_SECRET --env production
gh secret set CHROME_REFRESH_TOKEN --env production
```

### Release a subsequent version

Bump the extension version and commit the updated package and lockfile. Push to `main` and check the workflow result. To release the verified commit, push that commit to `prod` with `git push origin <verified-commit>:refs/heads/prod`. Avoid force pushes. A failed upload stops the job before submission. If an upload succeeded but submission failed, inspect the existing draft in the dashboard before retrying.
