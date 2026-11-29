import { dirname, resolve, sep } from "node:path";

import { defineConfig } from "vite-plus";

import { wrapperSourceRoots } from "./scripts/wrapper-source-roots.mjs";

const libraryRoot = resolve(import.meta.dirname, "packages/one-map-react");
const testsRoot = resolve(libraryRoot, "tests") + sep;
const sourceRoot = resolve(libraryRoot, "src") + sep;

/** Reuses web regressions against emitted modules, including their internal contexts. */
export default defineConfig({
  // Test-only access to installed wrapper sources, including linked checkouts.
  server: {
    fs: { allow: [resolve(import.meta.dirname), ...wrapperSourceRoots] },
  },
  plugins: [
    {
      name: "compiled-library-tests",
      enforce: "pre",
      resolveId: (specifier, importer) => {
        if (
          !importer ||
          !resolve(importer).startsWith(testsRoot) ||
          !(specifier.startsWith("./") || specifier.startsWith("../"))
        ) {
          return;
        }

        const sourceFile = resolve(dirname(importer), specifier);
        if (sourceFile.startsWith(sourceRoot)) {
          return resolve(
            libraryRoot,
            "dist",
            sourceFile.slice(sourceRoot.length)
          );
        }
      },
    },
  ],
  test: {
    name: "compiled-web",
    include: ["packages/one-map-react/tests/**/*.web.test.tsx"],
    environment: "jsdom",
    setupFiles: ["./packages/one-map-react/tests/setup-web.ts"],
  },
});
