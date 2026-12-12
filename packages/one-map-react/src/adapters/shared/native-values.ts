import type { Bounds, LngLat, Point } from "../../contracts/index.js";
import type {
  NativeBounds,
  NativeClickEvent,
  NativeLngLat,
  NativePoint,
} from "../../contracts/index.js";
import { featuresFromWrapper } from "./feature-values.js";
import { boundsFromGeographic, lngLatFromWrapper } from "./wrapper-values.js";
import type { NativeBoundsSnapshot } from "./wrapper-values.js";

/**
 * Adds named longitude and latitude fields to a coordinate tuple.
 *
 * @param coordinate - Longitude and latitude in degrees.
 * @returns A fresh tuple with non-enumerable `lng` and `lat` fields.
 */
export const nativeLngLat = ([lng, lat]: LngLat): NativeLngLat =>
  withHiddenFields([lng, lat] satisfies [number, number], { lng, lat });

/**
 * Adds named axes to a map-view point tuple.
 *
 * @param point - X and Y in native layout points.
 * @returns A fresh tuple with non-enumerable `x` and `y` fields.
 */
export const nativePoint = ([x, y]: Point): NativePoint =>
  withHiddenFields([x, y] satisfies [number, number], { x, y });

/**
 * Builds a NativeBounds value with geographic accessors on a corner tuple.
 *
 * @param bounds - Southwest and northeast corners.
 * @returns Bounds with desktop-style getter methods.
 */
export const nativeBounds = (bounds: Bounds): NativeBounds => {
  const [[west, south], [east, north]] = bounds;
  return withHiddenFields(
    [
      [west, south],
      [east, north],
    ] satisfies Bounds,
    {
      getWest: () => west,
      getSouth: () => south,
      getEast: () => east,
      getNorth: () => north,
      getSouthWest: () => nativeLngLat([west, south]),
      getNorthEast: () => nativeLngLat([east, north]),
      getNorthWest: () => nativeLngLat([west, north]),
      getSouthEast: () => nativeLngLat([east, south]),
      getCenter: () => nativeLngLat([(west + east) / 2, (south + north) / 2]),
      toArray: (): ReturnType<NativeBounds["toArray"]> => [
        [west, south],
        [east, north],
      ],
    }
  );
};

/**
 * Validates and snapshots native camera bounds without sorting the corners.
 *
 * @param bounds - A pair of corners, flat bounds, or geographic bounds methods.
 * @returns Owned southwest and northeast tuples of finite coordinates.
 * @throws When the input does not provide four finite coordinates.
 */
export const nativeBoundsInput = (bounds: unknown): NativeBoundsSnapshot =>
  Array.isArray(bounds) && bounds.length === 2
    ? [lngLatFromWrapper(bounds[0]), lngLatFromWrapper(bounds[1])]
    : boundsFromGeographic(bounds);

/**
 * Builds a native click payload from validated coordinates and features.
 *
 * @param lngLat - Geographic click coordinate.
 * @param point - Screen point in native layout units.
 * @param features - Optional queried features under the press.
 * @returns Normalized native click event.
 */
export const nativeClick = (
  lngLat: LngLat,
  point: Point,
  features?: ReadonlyArray<object>
): NativeClickEvent => {
  const event = { lngLat: nativeLngLat(lngLat), point: nativePoint(point) };
  if (features === undefined) {
    return event;
  }
  return { ...event, features: featuresFromWrapper(features, "Map press") };
};

const withHiddenFields = <Tuple extends object, Fields extends object>(
  tuple: Tuple,
  fields: Fields
): Tuple & Fields => {
  const value = Object.assign(tuple, fields);
  for (const key of Object.keys(fields)) {
    Object.defineProperty(value, key, {
      configurable: false,
      enumerable: false,
      writable: false,
    });
  }
  return value;
};
