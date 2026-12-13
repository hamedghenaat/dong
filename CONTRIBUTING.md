# Contributing to Dangi Dong

Thanks for your interest in improving Dangi Dong. This guide explains how the code
is organized and how to work in it.

## Principles

- **Privacy first.** No backend, no telemetry, no cloud sync. The Bearer token is
  read by the background worker from the browser's network requests (observe-only),
  kept in memory only (never persisted), per tab, and removed on logout/tab close.
  Authenticated requests use `credentials: 'omit'`.
- **Pure core.** Billing/tax/split logic is framework-free and deterministic — no
  Chrome APIs, no network, integer money math only.
- **Provider isolation.** Raw provider payloads are validated and normalized inside
  the provider layer and never leak into the domain or UI.
- **Minimum permissions.** `storage`, `scripting`, `activeTab`, `webRequest`
  (observe-only), and optional host access to `snappfood.ir` only.

## Getting started

The repository is an npm workspace.

```bash
npm install
npm test           # run all suites
npm run typecheck  # strict type-check across the workspace
npm run build      # produce apps/extension/dist
```

Load `apps/extension/dist` via `chrome://extensions` → Developer mode → Load unpacked.

## Project structure

```
apps/
  extension/                 The MV3 extension (the only platform-specific app)
    src/
      manifest.ts            MV3 manifest (defineManifest)
      background/            Service worker: auth fetch broker, session cache, badge
      content/               page-hook (MAIN world) capture + isolated relay
      popup/                 Zustand state machine + React mount
      options/               Local settings / privacy controls

packages/
  core-domain/               Pure engine (no browser, no network)
    src/money.ts             Integer money + largest-remainder allocate()
    src/invoice.ts           InvoiceSnapshot / InvoiceLine / SharedCharge types
    src/billing.ts           computeInvoice() pipeline
    src/split.ts             computeSplit() per-person allocation
    src/grouping.ts          group equivalent lines
    src/taxation.ts          VAT helpers

  providers/                 Provider integrations (raw payload -> domain model)
    src/shared/              Provider interface, RequestSpec, grouping key
    src/snappfood/           Zod schemas, adapters, local-basket parser, fixtures
    src/registry.ts          resolve provider by URL

  core-application/          Orchestration behind ports (no Chrome APIs)
    src/ports.ts             RequestExecutor, SessionContextProvider, ... interfaces
    src/use-cases/           loadInvoice, loadReorders
    src/services/            LocalDataService (preferences/people/splits)

  platform/                  Chrome implementations of the application ports
    src/messaging.ts         Typed runtime message protocol
    src/chrome-gateway.ts    Executor / session / localStorage providers
    src/chrome-storage.ts    chrome.storage.local KeyValueStore
    src/permissions.ts       Optional host-permission helpers

  ui/                        Farsi-first, RTL presentational layer
    src/farsi/strings.ts     All user-facing strings
    src/formatters/          Toman / Persian-digit money formatting
    src/components/          State screens, invoice summary, split editor, reorder list
    src/styles.css           RTL theme
```

### Dependency direction

```
extension → ui → core-application → providers → core-domain
                              platform ┘
```

Never import "outward": `core-domain` depends on nothing; `providers` depends only on
`core-domain`; `core-application` on `providers` + `core-domain`; `platform` and `ui`
on `core-application`; only `apps/extension` wires in Chrome specifics.

## How data flows at runtime

1. The page-world hook (`content/page-hook.ts`, MAIN world) observes SnappFood's own
   API responses only to harvest vendor details (`vendorCode → {id, VAT, delivery}`)
   and the vendor id. It forwards no response bodies of basket or order calls, and it
   never reads or modifies requests or headers.
2. The isolated content script relays non-secret vendor details to the background
   worker. The hook and the content script talk over a private `MessageChannel`,
   set up by a handshake that carries no data. A data-free ping reports local basket
   changes.
3. The background worker reads the Bearer token from SnappFood's own API requests
   using `chrome.webRequest` (observe-only, non-blocking), keeps only non-sensitive
   session details (query params, basket and vendor ids) in memory per tab, and
   never caches the token. It also observes (`onCompleted`) when SnappFood's own
   basket or pending call succeeds. It then makes its own read-only GET to
   `snappfood.ir` (`credentials: 'omit'`) to refresh the toolbar badge, and tells the
   popup to reload. It reads the page's `localStorage` for the local basket estimate.
4. The popup's use-cases fetch the basket or pending orders through the worker, build
   the normalized `InvoiceSnapshot`, run the pure `computeInvoice` / `computeSplit`,
   and render. The invoice source order is: (a) the server basket, exact, when
   SnappFood's basket call was seen on the tab; (b) the local basket estimate; (c) the
   server basket GET; (d) pending orders, with each order's detail fetched.

## Adding a new provider

1. Implement the `Provider` interface in `packages/providers/src/<name>/`.
2. Validate raw responses with Zod and map them to `InvoiceSnapshot` in an adapter —
   keep raw payloads out of the domain.
3. Register it in `packages/providers/src/registry.ts`.
4. Add the host to the manifest's optional host permissions.
5. Add golden tests that reconcile a real (sanitized) sample to its reported total.

## Conventions

- TypeScript strict mode; no `any` leaking across package boundaries.
- Money is always integer minor units; never use floats for currency. Use
  `allocate()` so parts sum exactly to the whole.
- Code, comments, and docs in English; all user-facing UI strings in Farsi, added to
  `packages/ui/src/farsi/strings.ts`.
- Never log tokens or raw sensitive payloads.

## Tests

Vitest runs from the repo root (`npm test`). Put unit tests next to the code as
`*.test.ts`. Reconciliation/golden tests live in `packages/providers` and
`packages/core-domain`.

## Commits & PRs

- Keep each commit focused and green (typecheck + tests pass).
- Describe the user-facing change and the why.
