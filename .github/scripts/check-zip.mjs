import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const unzip = (...args) => execFileSync("unzip", args, { encoding: "utf8" });
unzip("-tq", "dong.zip");
const files = new Set(unzip("-Z1", "dong.zip").trim().split("\n"));
const manifest = JSON.parse(unzip("-p", "dong.zip", "manifest.json"));
const pkg = JSON.parse(readFileSync("apps/extension/package.json", "utf8"));
assert.equal(manifest.version, pkg.version);
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, "Dong (دنگ) — تقسیم صورتحساب اسنپ‌فود");
for (const path of [
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_page,
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
  ...manifest.content_scripts.flatMap((entry) => entry.js),
  ...manifest.web_accessible_resources.flatMap((entry) => entry.resources),
]) {
  assert(files.has(path), `Missing extension file: ${path}`);
}
assert(![...files].some((file) => file.endsWith(".map")), "Unexpected source maps");
console.log(`Verified ${manifest.name} ${manifest.version} in dong.zip`);
