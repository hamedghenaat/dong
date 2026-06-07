import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

// Single root Vitest config. Path aliases mirror tsconfig.base.json so tests can
// import workspace packages by their public name without a build step.
export default defineConfig({
  resolve: {
    alias: {
      "@snappdong/core-domain": resolve(__dirname, "packages/core-domain/src/index.ts"),
      "@snappdong/core-application": resolve(__dirname, "packages/core-application/src/index.ts"),
      "@snappdong/providers": resolve(__dirname, "packages/providers/src/index.ts"),
      "@snappdong/platform": resolve(__dirname, "packages/platform/src/index.ts"),
      "@snappdong/ui": resolve(__dirname, "packages/ui/src/index.ts"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["packages/**/*.{test,spec}.ts", "apps/**/*.{test,spec}.ts"],
  },
});
