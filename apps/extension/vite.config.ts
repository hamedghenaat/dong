import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./src/manifest.js";

// Workspace aliases come from tsconfig.base.json `paths` (the single source of
// truth), so the Vite/Vitest alias maps can't drift from the TypeScript config.
const root = resolve(__dirname, "../..");
const paths = (JSON.parse(readFileSync(resolve(root, "tsconfig.base.json"), "utf8")).compilerOptions
  ?.paths ?? {}) as Record<string, string[]>;
const alias = {
  // styles.css subpath first so the bare "@snappdong/ui" alias can't shadow it.
  "@snappdong/ui/styles.css": resolve(root, "packages/ui/src/styles.css"),
  ...Object.fromEntries(
    Object.entries(paths).map(([name, [target]]) => [name, resolve(root, target!)]),
  ),
};

export default defineConfig({
  resolve: { alias },
  plugins: [react(), crx({ manifest })],
  build: {
    target: "esnext",
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: { port: 5173 },
  },
});
