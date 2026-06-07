import { defineConfig } from "vite";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./src/manifest.js";

const pkgRoot = resolve(__dirname, "../../packages");

// Alias workspace packages to their TS sources so Vite transpiles them as part
// of the app bundle (Vite does not transform files left in node_modules).
// NOTE: order matters — more specific subpaths must precede the bare package
// alias, otherwise "@snappdong/ui" prefix-matches "@snappdong/ui/styles.css".
const alias = {
  "@snappdong/ui/styles.css": resolve(pkgRoot, "ui/src/styles.css"),
  "@snappdong/core-domain": resolve(pkgRoot, "core-domain/src/index.ts"),
  "@snappdong/core-application": resolve(pkgRoot, "core-application/src/index.ts"),
  "@snappdong/providers": resolve(pkgRoot, "providers/src/index.ts"),
  "@snappdong/platform": resolve(pkgRoot, "platform/src/index.ts"),
  "@snappdong/ui": resolve(pkgRoot, "ui/src/index.ts"),
};

export default defineConfig({
  resolve: { alias },
  plugins: [react(), crx({ manifest })],
  build: {
    target: "esnext",
    sourcemap: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: { port: 5173 },
  },
});
