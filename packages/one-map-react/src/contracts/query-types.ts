import type { Point } from "./camera-types.js";
import type { FilterExpression } from "./layer-types.js";
import type { GeoJsonFeature } from "./source-types.js";

/**
 * Screen rectangle for rendered queries, top-left then bottom-right.
 *
 * The corners are `[x, y]` pairs in logical map-view units, matching
 * react-map-gl. RNMapbox receives them reordered to
 * `[top, left, bottom, right]`.
 */
export type ScreenBounds = readonly [Point, Point];

/**
 * Options for {@link MapRef.queryRenderedFeatures}.
 */
export interface QueryRenderedFeaturesOptions {
  /**
   * Style layer ids the query inspects. Omitted queries every layer.
   * An explicit empty list matches no native layers.
   */
  readonly layers?: ReadonlyArray<string>;
  /**
   * Filter expression limiting the query results.
   *
   * The filter is passed through structurally; each renderer validates the
   * operators it supports.
   */
  readonly filter?: FilterExpression;
}

/**
 * Options for {@link MapRef.querySourceFeatures}.
 */
export interface QuerySourceFeaturesOptions {
  /**
   * Layer inside a vector tile source to query.
   *
   * Ignored for GeoJSON sources. MapLibre Native vector queries require the field; RNMapbox forwards the
   * source-layer list, including an empty list when omitted.
   */
  readonly sourceLayer?: string;
  /**
   * Filter expression limiting the query results.
   *
   * The filter is passed through structurally; each renderer validates the
   * operators it supports.
   */
  readonly filter?: FilterExpression;
}

/**
 * A feature a map method targets, identified by source and feature id.
 *
 * `source` is the facade {@link Source} id. `sourceLayer` names the layer
 * inside a vector tile source. `id` is the feature id carried in the source
 * data, not the source or layer id.
 */
export interface FeatureIdentifier {
  /** Id of the source that owns the feature. */
  readonly source: string;
  /** Feature id carried in the source data. */
  readonly id: string | number;
  /** Nonempty layer name required when targeting a vector source. */
  readonly sourceLayer?: string;
}

/**
 * A JSON primitive value accepted in feature state.
 *
 * `null` and non-finite numbers are excluded by the portable contract; use
 * {@link MapRef.removeFeatureState} to clear a key.
 */
export type FeatureStateValue =
  | boolean
  | number
  | string
  | ReadonlyArray<FeatureStateValue>
  | { readonly [key: string]: FeatureStateValue };

/**
 * Runtime state merged onto an identified feature.
 *
 * Values are JSON; `null`, `undefined`, and non-finite numbers are rejected
 * so every backend stores the same shape. MapLibre wrappers drop `null`
 * keys, so the facade forbids them instead of forking behavior.
 */
export type FeatureState = Readonly<Record<string, FeatureStateValue>>;

/**
 * Rendered and source query methods shared by every adapter.
 */
export interface FeatureQueryMethods {
  /**
   * Queries features rendered at a screen point or rectangle.
   *
   * Only rendered features match: a feature in loaded-but-hidden state does
   * not. An empty successful result resolves to `[]`.
   *
   * @param target - `[x, y]` point, `[[left, top], [right, bottom]]`
   * rectangle, or `undefined` for the visible viewport.
   * @param options - Layer ids and filter limiting the query.
   * @returns Matched features in backend order, duplicates preserved.
   * @throws When the map ref is missing, a wrapper result is malformed,
   * or the renderer rejects the query.
   */
  queryRenderedFeatures: (
    target: Point | ScreenBounds | undefined,
    options?: QueryRenderedFeaturesOptions
  ) => Promise<ReadonlyArray<GeoJsonFeature>>;
  /**
   * Queries features in the tiles a source loaded.
   *
   * Results come from loaded tiles for the current viewport and zoom,
   * including features hidden by layer styling. Tile boundaries can clip
   * geometries or duplicate features. MapLibre Native uses the wrapper
   * GeoJSON `getData` path, which queries loaded source tiles on both OSes.
   *
   * @param sourceId - Facade id of the mounted source.
   * @param options - Vector source layer and filter limiting the query.
   * @returns Matched features in backend order, duplicates preserved.
   * @throws When the source is missing, a native source ref required by the
   * adapter is not mounted through a facade `Source`, the adapter cannot
   * query that source family, a required source layer is absent, or the
   * native wrapper returns a malformed feature result.
   */
  querySourceFeatures: (
    sourceId: string,
    options?: QuerySourceFeaturesOptions
  ) => Promise<ReadonlyArray<GeoJsonFeature>>;
}

/**
 * Feature-state methods shared by every adapter.
 */
export interface FeatureStateMethods {
  /**
   * Merges state onto an identified feature.
   *
   * Resolution acknowledges dispatch, not a completed repaint. The selected
   * renderer owns state lifetime across source remounts and style replacement.
   * The facade does not clear or replay state, order calls across lifetimes,
   * or cancel a call already sent to the SDK. Applications needing known state
   * explicitly remove and reapply it after the replacement source is ready.
   * Each new call uses the currently attached map or source ref.
   *
   * @param identifier - Source, feature id, and optional vector source layer.
   * @param state - JSON values merged onto the feature's state.
   * @returns A promise that adopts the wrapper call.
   * @throws When the identifier is malformed, a state value is `null`,
   * `undefined`, or a non-finite number, the map ref is missing, or the
   * wrapper call fails.
   */
  setFeatureState: (
    identifier: FeatureIdentifier,
    state: FeatureState
  ) => Promise<void>;
  /**
   * Reads the merged state of an identified feature.
   *
   * MapLibre wrappers apply removals on the next rendered frame, so a read
   * immediately after a removal may still report the removed keys.
   *
   * @param identifier - Source, feature id, and optional vector source layer.
   * @returns The feature's state, or `{}` when the feature has no state.
   * Native wrappers can report absent state as `null` or `undefined`.
   * @throws When the identifier is malformed, the map ref is missing, the
   * wrapper call fails, or a native wrapper returns malformed state.
   */
  getFeatureState: (identifier: FeatureIdentifier) => Promise<FeatureState>;
  /**
   * Removes a state key, or the feature's entire state.
   *
   * Resolution acknowledges dispatch. MapLibre wrappers apply removals on
   * the next rendered frame.
   *
   * @param identifier - Source, feature id, and optional vector source layer.
   * @param key - State key to remove. Omitted removes the whole state.
   * @returns A promise that adopts the wrapper call.
   * @throws When the identifier is malformed, the map ref is missing, or the
   * wrapper call fails.
   */
  removeFeatureState: (
    identifier: FeatureIdentifier,
    key?: string
  ) => Promise<void>;
}
