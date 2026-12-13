import mapboxgl from "mapbox-gl";
import { Map as MapboxMap } from "react-map-gl/mapbox";
import { Map as MaplibreMap } from "react-map-gl/maplibre";

import type { ExampleMaps } from "./ExampleMap.js";

/** Both browser backends, isolated from native dependencies. */
export const maps: ExampleMaps = { mapbox: MapboxMap, maplibre: MaplibreMap };

/**
 * Configures the public token before a Mapbox map is mounted.
 * @param token - Validated public Mapbox token.
 */
export const configureMapbox = (token: string): void => {
  if (token) {
    // The CommonJS runtime default owns the setter even when NodeNext types the module namespace.
    Object.assign(mapboxgl, { accessToken: token });
  }
};
