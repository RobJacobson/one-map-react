import type { ShapeSource } from "@rnmapbox/maps";
import type { ComponentRef } from "react";
import { createContext } from "react";

import { NativeSourceRegistry } from "../shared/index.js";

type ShapeRef = Pick<
  ComponentRef<typeof ShapeSource>,
  "getClusterExpansionZoom" | "getClusterLeaves" | "getClusterChildren"
>;

/** Registry of ShapeSource refs for one RNMapbox map. */
export type GeoJsonSourceRegistry = NativeSourceRegistry<ShapeRef, ShapeRef>;

/** Creates the source registry for one RNMapbox map. */
export const createGeoJsonSourceRegistry = (): GeoJsonSourceRegistry =>
  new NativeSourceRegistry((ref) => ref ?? undefined);

/** Sources rendered outside a map have no registration. */
export const GeoJsonSourceContext = createContext<GeoJsonSourceRegistry | null>(
  null
);
