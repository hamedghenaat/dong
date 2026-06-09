import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Workspace aliases come from tsconfig.base.json `paths` (the single source of
// truth), so the Vite/Vitest alias maps can't drift from the TypeScript config.
// (Inlined rather than imported from a shared module: Vitest's config loader
// externalizes local imports, which breaks them.)
const root = __dirname;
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
  test: {
    globals: true,
    environment: "node",
    include: ["packages/**/*.{test,spec}.ts", "apps/**/*.{test,spec}.ts"],
  },
});
