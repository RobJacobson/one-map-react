import type {
  Map as MapboxMap,
  setAccessToken,
} from "one-map-react/mapbox-native";
import type { Map as MaplibreMap } from "one-map-react/maplibre-native";

import type { ExampleMaps } from "./ExampleMap.js";

interface MapboxEntry {
  readonly Map: typeof MapboxMap;
  readonly setAccessToken: typeof setAccessToken;
}

interface MaplibreEntry {
  readonly Map: typeof MaplibreMap;
}

/** Resolves only the selected map, avoiding unselected SDK initialization. */
export const maps: ExampleMaps = {
  get mapbox() {
    return mapboxEntry().Map;
  },
  get maplibre() {
    // oxlint-disable-next-line typescript/no-require-imports, typescript/no-unsafe-assignment -- Metro must see a literal require without initializing the unselected SDK.
    const entry: MaplibreEntry = require("one-map-react/maplibre-native");
    return entry.Map;
  },
};

/**
 * Configures the public token before mounting a selected Mapbox map.
 *
 * @param token - Validated public Mapbox token.
 * @returns Completion of the native token setter when supplied.
 */
export const configureMapbox = async (token: string): Promise<void> => {
  if (token) {
    await mapboxEntry().setAccessToken(token);
  }
};

const mapboxEntry = (): MapboxEntry => {
  // oxlint-disable-next-line typescript/no-require-imports, typescript/no-unsafe-assignment -- Keep RNMapbox initialization behind the selected backend.
  const entry: MapboxEntry = require("one-map-react/mapbox-native");
  return entry;
};
