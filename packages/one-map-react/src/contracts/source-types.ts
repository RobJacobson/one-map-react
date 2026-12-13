import type { ReactNode } from "react";

import type { LngLat } from "./camera-types.js";

/**
 * GeoJSON geometry accepted by the shared GeoJSON {@link Source}.
 */
export interface GeoJsonGeometry {
  /** Geometry type such as `Point` or `LineString`. */
  readonly type: string;
  /** Position arrays for ordinary geometries. */
  readonly coordinates?: unknown;
  /** Member geometries of a `GeometryCollection`. */
  readonly geometries?: ReadonlyArray<GeoJsonGeometry>;
}

/**
 * GeoJSON feature accepted by the shared GeoJSON {@link Source}.
 */
export interface GeoJsonFeature {
  /** Discriminates GeoJSON features. */
  readonly type: "Feature";
  /** Stable feature id used by filters, feature state, and queries. */
  readonly id?: string | number;
  /** Source identifier included by rendered feature queries when available. */
  readonly source?: string;
  /** Vector source-layer identifier when included by the renderer. */
  readonly sourceLayer?: string;
  /** Feature attributes available to expressions. */
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type -- Feature attributes are selected by the caller’s source schema.
  readonly properties?: Readonly<Record<string, unknown>> | null;
  /** Feature geometry. */
  readonly geometry: GeoJsonGeometry;
}

/**
 * GeoJSON FeatureCollection accepted by the shared GeoJSON {@link Source}.
 */
export interface GeoJsonFeatureCollection {
  /** Discriminates GeoJSON feature collections. */
  readonly type: "FeatureCollection";
  /** Features drawn by child layers. */
  readonly features: ReadonlyArray<GeoJsonFeature>;
}

/**
 * GeoJSON object accepted as source data.
 */
export type GeoJsonData =
  | GeoJsonFeatureCollection
  | GeoJsonFeature
  | GeoJsonGeometry;

/**
 * Geographic corners of a georeferenced image source, ordered top-left,
 * top-right, bottom-right, bottom-left.
 */
export type ImageSourceCorners = readonly [LngLat, LngLat, LngLat, LngLat];

interface SourceBaseProps {
  /**
   * Nonempty stable source id used by child layers. Changing it requires
   * remounting the source, for example with a React `key`.
   */
  readonly id: string;
  /** Nested layers drawing this source. */
  readonly children?: ReactNode;
}

/**
 * GeoJSON source creation options shared by every adapter.
 */
export interface GeoJsonSourceProps extends SourceBaseProps {
  /** Selects the GeoJSON source family. */
  readonly type: "geojson";
  /**
   * GeoJSON object or a URL that returns one. Updating `data` redraws the
   * source without remounting.
   * Renderer source specification options remain creation-only.
   */
  readonly data: GeoJsonData | string;
  /** Maximum zoom level at which to create vector tiles. */
  readonly maxzoom?: number;
  /** Tile buffer size on each side; 512 equals one tile width. */
  readonly buffer?: number;
  /** Douglas-Peucker simplification tolerance. */
  readonly tolerance?: number;
  /** Calculate line distance metrics, required by `line-gradient`. */
  readonly lineMetrics?: boolean;
  /** Enables clustering on point data. */
  readonly cluster?: boolean;
  /** Cluster radius in pixels; 512 equals one tile width. */
  readonly clusterRadius?: number;
  /** Maximum zoom level at which points are clustered. */
  readonly clusterMaxZoom?: number;
  /** Minimum points required to form a cluster. */
  readonly clusterMinPoints?: number;
  /**
   * Aggregated properties computed on generated clusters. Each value is a
   * `[reduceExpression, mapExpression]` pair kept structurally intact.
   */
  readonly clusterProperties?: Readonly<Record<string, ReadonlyArray<unknown>>>;
  /**
   * Generate ids for features that lack one.
   *
   * @throws Not available on native maps: the pinned native wrappers do not
   * declare a `generateId` source prop.
   */
  readonly generateId?: boolean;
  /**
   * Property promoted to the feature id. Forwarded on mapbox-native.
   *
   * @throws Not available on maplibre-native: the pinned MapLibre
   * `GeoJSONSource` declares no `promoteId` prop.
   */
  readonly promoteId?: string;
}

interface TileSourceBaseProps extends SourceBaseProps {
  /** URL of a TileJSON document. Supply only one of `url` and `tiles`. */
  readonly url?: string;
  /** Tile URL templates such as `https://…/{z}/{x}/{y}`. */
  readonly tiles?: ReadonlyArray<string>;
  /** Minimum zoom level at which tiles are displayed, 0–22. */
  readonly minzoom?: number;
  /** Maximum zoom level at which tiles are displayed, 0–22. */
  readonly maxzoom?: number;
}

/**
 * Vector tile source creation options shared by every adapter.
 */
export interface VectorSourceProps extends TileSourceBaseProps {
  /** Selects the vector tile source family. */
  readonly type: "vector";
  /** Tile coordinate scheme; `tms` inverts the y axis. */
  readonly scheme?: "xyz" | "tms";
  /** Attribution text shown with the map's attribution control. */
  readonly attribution?: string;
}

/**
 * Raster tile source creation options shared by every adapter.
 */
export interface RasterSourceProps extends TileSourceBaseProps {
  /** Selects the raster tile source family. */
  readonly type: "raster";
  /** Tile coordinate scheme; `tms` inverts the y axis. */
  readonly scheme?: "xyz" | "tms";
  /** Tile edge length in pixels; 512 by default. */
  readonly tileSize?: number;
  /** Attribution text shown with the map's attribution control. */
  readonly attribution?: string;
}

/**
 * Source options for raster digital elevation model (DEM) tiles.
 * Hillshade layers and terrain rendering use these tiles as elevation data.
 */
export interface RasterDemSourceProps extends TileSourceBaseProps {
  /** Selects the raster DEM source family. */
  readonly type: "raster-dem";
  /** Tile edge length in pixels; 512 by default. */
  readonly tileSize?: number;
  /**
   * Attribution text shown with the map's attribution control.
   *
   * @throws Not available on mapbox-native: the pinned RNMapbox
   * `RasterDemSource` declares no `attribution` prop.
   */
  readonly attribution?: string;
  /**
   * Tile coordinate scheme; `tms` inverts the y axis.
   *
   * @throws Not available on native maps: the pinned native DEM wrappers
   * declare no `scheme` or `tms` prop.
   */
  readonly scheme?: "xyz" | "tms";
  /**
   * Elevation encoding formula of the tileset.
   *
   * @throws Not available on mapbox-native: the pinned RNMapbox
   * `RasterDemSource` declares no `encoding` prop.
   */
  readonly encoding?: "mapbox" | "terrarium";
}

/**
 * Georeferenced image source options shared by every adapter.
 *
 * `url` and `coordinates` may be updated without remounting. Bundled native
 * asset handles are host-specific and remain named native extension work.
 */
export interface ImageSourceProps extends SourceBaseProps {
  /** Selects the georeferenced image source family. */
  readonly type: "image";
  /** HTTP(S) URL of the source image. Animated GIFs are not supported. */
  readonly url: string;
  /** Top-left, top-right, bottom-right, bottom-left corners. */
  readonly coordinates: ImageSourceCorners;
}

/**
 * Props for the shared {@link Source}, discriminated by `type`.
 *
 * `id`, `type`, and every option except GeoJSON `data` and image
 * `url`/`coordinates` are creation inputs: changing them throws and requires
 * remounting the source with a new React `key`.
 */
export type SourceProps =
  | GeoJsonSourceProps
  | VectorSourceProps
  | RasterSourceProps
  | RasterDemSourceProps
  | ImageSourceProps;
