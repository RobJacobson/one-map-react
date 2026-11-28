import { fileURLToPath } from "node:url";

import { defineConfig } from "vite-plus";

import { reactCompiler } from "../../scripts/react-compiler.mjs";

const styleSpec = "@maplibre/maplibre-gl-style-spec";
const geoJson = "@types/geojson";
const styleSpecDeclaration = "vendor/maplibre-gl-style-spec.d.ts";

const resolvePackageFile = (name: string, fileName: string): string =>
  fileURLToPath(new URL(fileName, import.meta.resolve(`${name}/package.json`)));

export default defineConfig({
  pack: {
    plugins: [reactCompiler()],
    entry: ["src/**/*.ts", "src/**/*.tsx"],
    outDir: "dist",
    unbundle: true,
    dts: { tsconfig: "../../tsconfig.build.json" },
    tsconfig: "../../tsconfig.build.json",
    format: ["esm"],
    deps: {
      neverBundle: true,
      dts: { alwaysBundle: styleSpec },
      onlyBundle: [styleSpec],
    },
    // Keep the bundled declaration outside node_modules so it survives packing.
    outputOptions: (options) => ({
      ...options,
      entryFileNames: (chunk) => {
        if (chunk.facadeModuleId?.endsWith(`/${styleSpec}/dist/index.d.ts`)) {
          return styleSpecDeclaration;
        }
        return typeof options.entryFileNames === "function"
          ? options.entryFileNames(chunk)
          : (options.entryFileNames ?? "[name].js");
      },
      // The style spec refers to GeoJSON through an ambient namespace.
      banner: ({ fileName }) =>
        fileName === styleSpecDeclaration
          ? 'import type * as GeoJSON from "./geojson.js";'
          : "",
    }),
    copy: [
      {
        from: resolvePackageFile(styleSpec, "LICENSE.txt"),
        rename: "LICENSE.maplibre-gl-style-spec.txt",
      },
      {
        from: resolvePackageFile(geoJson, "index.d.ts"),
        rename: "vendor/geojson.d.ts",
      },
      {
        from: resolvePackageFile(geoJson, "LICENSE"),
        rename: "LICENSE.geojson.txt",
      },
    ],
    exports: false,
    outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  },
});
