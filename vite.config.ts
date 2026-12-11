import { fileURLToPath } from "node:url";

import { oxlintConfig } from "@robjacobson/react-style-guide/oxlint";
import { defineConfig } from "vite-plus";

import { wrapperSourceRoots } from "./scripts/wrapper-source-roots.mjs";

export default defineConfig({
  fmt: {
    printWidth: 80,
    tabWidth: 2,
    useTabs: false,
    singleQuote: false,
    jsxSingleQuote: false,
    semi: true,
    trailingComma: "es5",
    arrowParens: "always",
    sortPackageJson: false,
    sortImports: {
      groups: [
        ["builtin", "bun-runtime"],
        "external",
        ["internal", "subpath"],
        ["parent", "sibling", "index"],
        "unknown",
      ],
      customGroups: [
        { groupName: "bun-runtime", elementNamePattern: ["bun", "bun:*"] },
      ],
      newlinesBetween: true,
    },
    ignorePatterns: [
      "**/node_modules/**",
      "**/dist/**",
      "**/artifacts/**",
      "**/coverage/**",
      "**/.agents/**",
      "**/.codex/**",
      "**/bun.lock",
      "**/*.md",
    ],
  },
  lint: {
    extends: [oxlintConfig],
    env: { ...oxlintConfig.env, jest: true },
    ignorePatterns: [
      ...oxlintConfig.ignorePatterns,
      "**/dist/**",
      "**/artifacts/**",
      "**/coverage/**",
      "**/.agents/**",
      "**/.codex/**",
    ],
  },
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: [
            "packages/one-map-react/tests/**/*.test.ts",
            "packages/example-map/tests/**/*.test.ts",
          ],
          environment: "node",
        },
      },
      {
        // Computed SDK imports must also load when linked outside this checkout.
        server: {
          fs: {
            allow: [
              fileURLToPath(new URL(".", import.meta.url)),
              ...wrapperSourceRoots,
            ],
          },
        },
        resolve: {
          alias: [
            {
              find: "one-map-react/native-extensions",
              replacement: fileURLToPath(
                new URL(
                  "./packages/one-map-react/src/native-extensions.ts",
                  import.meta.url
                )
              ),
            },
          ],
        },
        test: {
          name: "web",
          include: [
            "apps/web/tests/**/*.web.test.tsx",
            "packages/one-map-react/tests/**/*.web.test.tsx",
            "packages/example-map/tests/**/*.web.test.tsx",
            "packages/example-map/tests/**/*.web.test.jsx",
          ],
          environment: "jsdom",
          setupFiles: ["./packages/one-map-react/tests/setup-web.ts"],
        },
      },
    ],
  },
});
