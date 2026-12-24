import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "../package.json";

/**
 * Manifest V3 with minimum permissions:
 *  - `storage` for local-only preferences/people/sessions
 *  - `scripting` to (re)inject content scripts after the user grants access
 *  - `activeTab` so opening the popup can read ONLY the current tab's URL (to
 *    detect snappfood.ir) without the broad `tabs` history permission
 *  - `webRequest` (observe-only, no blocking) reads the Authorization header of
 *    SnappFood's own /mobile/ API calls so the token never passes through page
 *    JavaScript.
 *  - host access is OPTIONAL and limited to snappfood.ir; requested on first use,
 *    never all-sites.
 *
 * The content scripts target snappfood.ir but only run once the optional host
 * permission is granted.
 */
export default defineManifest({
  manifest_version: 3,
  name: "Dong (دنگ) — تقسیم صورتحساب اسنپ‌فود",
  description: "محاسبهٔ مبلغ نهایی هر آیتم و تقسیم صورتحساب در اسنپ‌فود.",
  version: pkg.version,
  icons: {
    "16": "src/assets/icon-16.png",
    "32": "src/assets/icon-32.png",
    "48": "src/assets/icon-48.png",
    "128": "src/assets/icon-128.png",
  },
  action: {
    default_title: "Dong (دنگ) — تقسیم صورتحساب اسنپ‌فود",
    default_popup: "src/popup/index.html",
    default_icon: {
      "16": "src/assets/icon-16.png",
      "32": "src/assets/icon-32.png",
      "48": "src/assets/icon-48.png",
      "128": "src/assets/icon-128.png",
    },
  },
  options_page: "src/options/index.html",
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  permissions: ["storage", "scripting", "activeTab", "webRequest"],
  host_permissions: ["https://raw.githubusercontent.com/hamedghenaat/dong/*"],
  optional_host_permissions: ["https://snappfood.ir/*"],
  content_scripts: [
    {
      matches: ["https://snappfood.ir/*"],
      js: ["src/content/page-hook.ts"],
      run_at: "document_start",
      world: "MAIN",
    },
    {
      matches: ["https://snappfood.ir/*"],
      js: ["src/content/index.ts"],
      run_at: "document_start",
    },
  ],
});
