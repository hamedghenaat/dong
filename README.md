# Dong 🍉

Made by [Hamed Ghenaat](https://hamedghenaat.com/). · [راهنمای فارسی](docs/Dong.fa.md)

A privacy-first Chrome (Manifest V3) extension for **snappfood.ir** that computes
the **true final payable amount per item** in your basket or pending order — after
item discounts, basket coupons, VAT (calculated _after_ discounts), and VAT-free
shared charges like delivery — and lets you **split the invoice between people**.

Everything runs **locally**. No backend, no cloud sync, no telemetry. The
SnappFood session Bearer token is captured by the background worker from the
browser's own network requests (observe-only), kept **in memory only** (never
written to disk), and never passed through page JavaScript.

![Dong receipt in light and dark modes](docs/dong-themes.png)

## Features

- **Midnight mode** — Dong starts in light mode. Tap the moon to switch to midnight and the sun to return to light. The popup, separate window and settings share your choice.
- **Per-item final payable** — VAT-after-discount, item discounts, basket coupon
  allocated proportionally across taxable lines, delivery kept VAT-free.
- **Live basket** — reads the current basket from the page; if the server has no
  basket yet (SnappFood keeps it in `localStorage` until checkout), the invoice is
  computed locally from the same data the site uses for its cart preview.
- **Invoice splitting** — add people, assign per-item quantities, and choose how
  shared charges divide (equal / proportional / manual); per-person totals always
  reconcile to the invoice total.
- **Past orders** — filter previous orders by vendor category, saved address and Persian date range. Each page uses the same filters. History rows omit order codes.
- **Toolbar badge** — shows the live item count when a basket is detected.
- **Farsi-first, RTL** UI with Toman / Persian-digit formatting.

## Architecture (modular monolith, workspace)

```
apps/extension             MV3 shell: manifest, background, content scripts, popup, options
packages/core-domain       Pure billing / tax / split engine (no browser, no network)
packages/providers         Provider integrations (SnappFood adapters, Zod schemas, registry)
packages/core-application  Use-cases + ports (interfaces)
packages/platform          Chrome implementations of the ports (storage, messaging, fetch)
packages/ui                Farsi-first, RTL presentational components + formatters
```

Dependencies flow inward: `extension → ui → core-application → providers →
core-domain`. The domain and application layers contain **zero Chrome APIs**, so the
same core can back a future Android app.

Patterns: Ports & Adapters (clean architecture), Strategy (fee-allocation & split
modes), Adapter (provider payload → normalized model), Registry (provider by URL),
and a pure functional calculation core with integer money math and largest-remainder
rounding so line totals always reconcile to the invoice total.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for a deeper tour of the codebase.

## Develop

The repo is an npm workspace.

```bash
npm install
npm test                                  # engine + adapter + use-case test suites
npm run typecheck                         # strict type-check across the workspace
npm run build                             # build the loadable extension into apps/extension/dist
npm run icons --workspace @snappdong/extension   # regenerate the watermelon icons after a logo change
npm run dev                               # Vite dev server with HMR
```

The icon generator uses a local Chrome, Brave or Chromium installation. Set `ICON_BROWSER` to the browser executable if needed. The generated PNGs are checked in, so ordinary builds can skip this step.

### Load it in Chrome

1. `npm run build`
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**.
3. Select `apps/extension/dist`.
4. Open `snappfood.ir`, click the extension, grant access for snappfood.ir, add items
   to a basket, and you'll see the per-item invoice and split tools.

## Privacy

See [PRIVACY.md](./PRIVACY.md). Short version: all processing is on-device, tokens are
never persisted, and only data you choose to keep locally (preferences, people names,
optional card number and saved splits) is stored via `chrome.storage.local`.

## Publishing

See [docs/STORE-LISTING.md](./docs/STORE-LISTING.md) for the Chrome Web Store
submission checklist.

## License

MIT
