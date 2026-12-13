import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

import type { FeatureState } from "../src/contracts/index.js";

const require = createRequire(import.meta.url);

interface BabelCompiler {
  transformSync(
    source: string,
    options: {
      filename: string;
      configFile: false;
      babelrc: false;
      presets: Array<string>;
    }
  ): { code?: string | null } | null;
}

const isBabelCompiler = (value: unknown): value is BabelCompiler =>
  typeof value === "object" &&
  value !== null &&
  "transformSync" in value &&
  typeof value.transformSync === "function";

interface SourceState {
  updateState: (
    layer: string,
    id: number | string,
    state: FeatureState
  ) => void;
  removeFeatureState: (
    layer: string,
    id: number | string,
    key?: string
  ) => void;
  getState: (layer: string, id: number | string) => FeatureState;
  initializeTileState: (tile: StateTile, style: StateStyle) => void;
  coalesceChanges: (tiles: StateTileMap, style: StateStyle) => void;
}

interface StateTile {
  refreshFeatureState?(): void;
  setFeatureState?(): void;
}
interface StateStyle {
  readonly sourceCaches?: object;
}
type StateTileMap = Record<string, StateTile> | StateTile;

interface StateModule {
  default?: new () => SourceState;
  SourceFeatureState?: new () => SourceState;
}

const readSourceMap = (input: unknown) => {
  if (
    !input ||
    typeof input !== "object" ||
    !("sources" in input) ||
    !Array.isArray(input.sources) ||
    !("sourcesContent" in input) ||
    !Array.isArray(input.sourcesContent)
  ) {
    throw new Error("Installed Mapbox GL JS source map is malformed.");
  }
  return {
    sources: input.sources as Array<unknown>,
    sourcesContent: input.sourcesContent as Array<unknown>,
  };
};

/**
 * Runs the installed SDK state queue without constructing a map or renderer.
 *
 * @param backend - Pinned web SDK whose source-state implementation to load.
 * @returns Feature-state calls and the SDK's frame coalescence operation.
 */
export const sdkFeatureState = (backend: "mapbox" | "maplibre") => {
  const mapbox = backend === "mapbox";
  const sourceMap = mapbox
    ? readSourceMap(
        JSON.parse(
          readFileSync(
            require.resolve("mapbox-gl/dist/mapbox-gl.js.map"),
            "utf8"
          )
        )
      )
    : undefined;
  const source = sourceMap
    ? sourceMap.sourcesContent[
        sourceMap.sources.findIndex(
          (name) =>
            typeof name === "string" && name.endsWith("/source/source_state.ts")
        )
      ]
    : readFileSync(
        resolve(
          dirname(require.resolve("maplibre-gl/package.json")),
          "src/source/source_state.ts"
        ),
        "utf8"
      );
  if (
    typeof source !== "string" ||
    !source.includes("class SourceFeatureState")
  ) {
    throw new Error("Installed SDK source-state implementation is missing.");
  }
  const babel: unknown = require("@babel/core");
  if (!isBabelCompiler(babel)) {
    throw new Error("SDK state compiler is unavailable.");
  }
  const compiled = babel.transformSync(source, {
    filename: "source_state.ts",
    configFile: false,
    babelrc: false,
    presets: ["module:@react-native/babel-preset"],
  });
  if (typeof compiled?.code !== "string" || compiled.code.length === 0) {
    throw new Error("SDK state compilation failed.");
  }
  const exports: StateModule = {};
  // Keep SDK errors in this realm so the smoke's normal Error handling sees them.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The compiled CommonJS function receives the two bindings declared here.
  const load = new Function("exports", "require", compiled.code) as (
    moduleExports: StateModule,
    resolveDependency: (
      name: string
    ) => object | string | number | boolean | null | undefined
  ) => void;
  load(exports, (name) => {
    if (name.includes("util/util")) {
      return { extend: Object.assign };
    }
    const dependency: unknown = require(name);
    if (
      dependency === null ||
      dependency === undefined ||
      typeof dependency === "object" ||
      typeof dependency === "string" ||
      typeof dependency === "number" ||
      typeof dependency === "boolean" ||
      typeof dependency === "function"
    ) {
      return dependency;
    }
    throw new Error(`Unexpected SDK test dependency export: ${name}`);
  });
  const State = exports.default ?? exports.SourceFeatureState;
  if (!State) {
    throw new Error("SDK SourceFeatureState is missing.");
  }
  const state = new State();
  state.initializeTileState(
    { refreshFeatureState: () => {}, setFeatureState: () => {} },
    {}
  );
  const layer = "_geojsonTileLayer";
  return {
    setFeatureState: (id: number | string, value: FeatureState) =>
      state.updateState(layer, id, value),
    getFeatureState: (id: number | string) => state.getState(layer, id),
    removeFeatureState: (id: number | string, key?: string) =>
      state.removeFeatureState(layer, id, key),
    coalesce: () =>
      state.coalesceChanges(mapbox ? {} : { setFeatureState: () => {} }, {}),
  };
};
