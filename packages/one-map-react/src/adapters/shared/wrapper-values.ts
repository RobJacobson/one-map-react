import type {
  Bounds,
  CameraCommandOptions,
  CameraEasing,
  LngLat,
  Padding,
} from "../../contracts/index.js";
import type { ImageSourceCorners } from "../../contracts/index.js";

/** Logical dimensions measured by a React Native layout event. */
export interface NativeLayoutSize {
  /** Measured width in logical units. */
  readonly width: number;
  /** Measured height in logical units. */
  readonly height: number;
}

/** Finite southwest and northeast corners owned by the native adapter. */
export type NativeBoundsSnapshot = [
  southwest: MutableCorner,
  northeast: MutableCorner,
];

/**
 * Preserves layout state identity when the measured dimensions repeat.
 *
 * @param previous - Last measured size, if available.
 * @param width - Measured width in logical units.
 * @param height - Measured height in logical units.
 * @returns The previous size or the newly measured dimensions.
 */
export const updateLayoutSize = (
  previous: NativeLayoutSize | undefined,
  width: number,
  height: number
): NativeLayoutSize =>
  previous?.width === width && previous.height === height
    ? previous
    : { width, height };

/**
 * Reads a finite numeric wrapper result without coercion.
 *
 * @param value - Wrapper result.
 * @param name - Description used in validation errors.
 * @returns The unchanged finite number.
 * @throws When the wrapper returned a non-finite or nonnumeric value.
 */
export const finiteNumber = (value: unknown, name: string): number => {
  if (!isFiniteNumber(value)) {
    throw new Error(`${name} must be a finite number.`);
  }

  return value;
};

/**
 * Fills omitted padding sides with zero.
 *
 * @param padding - Partial padding, one number for every side, or omitted.
 * @returns Padding with `top`, `right`, `bottom`, and `left`.
 */
export const normalizePadding = (
  padding?: Padding | number
): Required<Padding> => {
  if (typeof padding === "number") {
    return { top: padding, right: padding, bottom: padding, left: padding };
  }

  return {
    top: padding?.top ?? 0,
    right: padding?.right ?? 0,
    bottom: padding?.bottom ?? 0,
    left: padding?.left ?? 0,
  };
};

/**
 * Converts bounds to `[west, south, east, north]`.
 *
 * @param bounds - Normalized southwest then northeast corners.
 * @returns A new mutable flat bounds tuple. West may be greater than east.
 */
export const toFlatBounds = (
  bounds: NativeBoundsSnapshot
): [number, number, number, number] => {
  const [[west, south], [east, north]] = bounds;
  return [west, south, east, north];
};

/**
 * Reads `[west, south, east, north]` as southwest then northeast.
 *
 * @param flat - Wrapper bounds in west, south, east, north order.
 * @returns Common bounds.
 * @throws When the input is not a tuple of exactly four finite numbers.
 */
export const boundsFromFlat = (flat: unknown): Bounds => {
  const bounds = parseFlatBounds(flat);

  if (!bounds) {
    throw new Error("Flat bounds must be [west, south, east, north].");
  }

  return bounds;
};

/**
 * Reads a flat tuple or falls back to geographic bounds methods.
 *
 * @param value - `LngLatBounds` methods or `[west, south, east, north]`.
 * @returns Fresh southwest and northeast corners.
 * @throws When neither representation provides four finite coordinates.
 */
export const boundsFromGeographic = (value: unknown): NativeBoundsSnapshot => {
  const bounds = parseFlatBounds(value) ?? boundsFromCornerMethods(value);

  if (bounds) {
    return bounds;
  }

  throw new Error(
    "Map bounds must be [west, south, east, north] or southwest and northeast methods."
  );
};

/**
 * Reads a center from a tuple or a wrapper longitude/latitude object.
 *
 * @param value - `[longitude, latitude]`, `{ lng, lat }`, or `{ lon, lat }`.
 * @param InvalidCoordinateError - Error class for invalid coordinates. Defaults to `Error`.
 * @returns A fresh longitude/latitude tuple.
 * @throws When neither shape contains both finite numbers.
 */
export const lngLatFromWrapper = (
  value: unknown,
  InvalidCoordinateError: new (message: string) => Error = Error
): MutableCorner => {
  const tuple = readFinitePair(value);
  if (tuple) {
    return tuple;
  }

  if (isRecord(value)) {
    const longitude = finiteField(value, "lng") ?? finiteField(value, "lon");
    const latitude = finiteField(value, "lat");

    if (longitude !== undefined && latitude !== undefined) {
      return [longitude, latitude];
    }
  }

  throw new InvalidCoordinateError(
    "A map coordinate must contain longitude and latitude."
  );
};

/**
 * Reads a view point from a tuple or `{ x, y }`.
 *
 * @param value - `[x, y]` or a point with `x` and `y`.
 * @param tupleX - First tuple element already read when resolving a query overload.
 * @returns A fresh mutable x/y tuple in logical map-view units.
 * @throws When both numbers are not present.
 */
export const pointFromWrapper = (
  value: unknown,
  tupleX?: number
): [x: number, y: number] => {
  const tuple = readFinitePair(value, tupleX);
  if (tuple) {
    return tuple;
  }

  if (isRecord(value)) {
    const x = finiteField(value, "x");
    const y = finiteField(value, "y");

    if (x !== undefined && y !== undefined) {
      return [x, y];
    }
  }

  throw new Error("A map point must contain x and y.");
};

/**
 * Rejects animation requests on `jumpTo`.
 *
 * @param options - Command options.
 * @throws When `easing` is set or `duration` is any number other than `0`.
 */
export const rejectJumpTiming = (
  options: Pick<CameraCommandOptions, "duration" | "easing">
): void => {
  if (options.easing !== undefined) {
    throw new Error("jumpTo does not accept an easing function.");
  }

  if (options.duration !== undefined && options.duration !== 0) {
    throw new Error(
      "jumpTo does not accept a duration. Use easeTo or flyTo to animate."
    );
  }
};

/**
 * Rejects an easing function on a native command.
 *
 * @param easing - Easing function, when the caller passed one.
 * @throws When `easing` is set. Native movement comes from the command name.
 */
export const rejectNativeEasing = (easing: CameraEasing | undefined): void => {
  if (easing !== undefined) {
    throw new Error(
      "An easing function is not available on native maps. jumpTo, easeTo, and flyTo select the movement."
    );
  }
};

/**
 * Copies a caller's list of strings into a mutable wrapper argument.
 *
 * @param values - Layer IDs or tile URL templates.
 * @returns A new array for the wrapper to own.
 * @throws TypeError when a JavaScript caller passes a non-array value.
 */
export const copyNativeStringArray = (
  values: ReadonlyArray<string>
): Array<string> => {
  const isArray: boolean = Array.isArray(values);
  if (!isArray) {
    throw new TypeError("Expected an array for the native wrapper.");
  }

  return values.slice();
};

/**
 * Copies the four image corners into mutable tuples for a native wrapper.
 *
 * @param corners - Top-left, top-right, bottom-right, and bottom-left corners.
 * @returns A new tuple containing four new coordinate pairs.
 */
export const copyNativeImageCorners = (
  corners: ImageSourceCorners
): [MutableCorner, MutableCorner, MutableCorner, MutableCorner] => [
  copyCorner(corners[0]),
  copyCorner(corners[1]),
  copyCorner(corners[2]),
  copyCorner(corners[3]),
];

/**
 * Copies tile templates supplied to a native source.
 *
 * @param tiles - Tile URL templates, if supplied.
 * @returns A new mutable template list, or undefined when absent.
 * @throws TypeError when a JavaScript caller passes a non-array value.
 */
export const copyOptionalNativeTiles = (
  tiles: ReadonlyArray<string> | null | undefined
): Array<string> | undefined =>
  tiles === null || tiles === undefined
    ? undefined
    : copyNativeStringArray(tiles);

type MutableCorner = [number, number];

const copyCorner = (corner: LngLat): MutableCorner => [corner[0], corner[1]];

/**
 * Checks for non-null wrapper objects, including arrays with named properties.
 *
 * @param value - Value received from the wrapper.
 * @returns Whether the input is a non-null object.
 */
// oxlint-disable-next-line quality/no-unsafe-dictionary-type -- Wrapper objects enter here before individual fields are interpreted.
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Snapshots an array containing exactly two finite coordinates.
 *
 * @param value - Candidate coordinate pair.
 * @param firstCoordinate - First coordinate already read by a query overload.
 * @returns A fresh pair, or undefined for an invalid coordinate pair.
 */
export const readFinitePair = (
  value: unknown,
  firstCoordinate?: number
): [number, number] | undefined => {
  if (!Array.isArray(value) || value.length !== 2) {
    return undefined;
  }

  const first: unknown = firstCoordinate ?? value[0];
  if (!isFiniteNumber(first)) {
    return undefined;
  }

  const second: unknown = value[1];
  return isFiniteNumber(second) ? [first, second] : undefined;
};

const parseFlatBounds = (flat: unknown): NativeBoundsSnapshot | undefined => {
  if (!Array.isArray(flat) || flat.length !== 4) {
    return undefined;
  }

  return snapshotBounds(flat[0], flat[1], flat[2], flat[3]);
};

const boundsFromCornerMethods = (
  value: unknown
): NativeBoundsSnapshot | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }
  const read = (name: string): number | undefined => {
    const method = value[name];
    const result: unknown =
      typeof method === "function" ? method.call(value) : undefined;
    return isFiniteNumber(result) ? result : undefined;
  };
  return snapshotBounds(
    read("getWest"),
    read("getSouth"),
    read("getEast"),
    read("getNorth")
  );
};

const snapshotBounds = (
  west: unknown,
  south: unknown,
  east: unknown,
  north: unknown
): NativeBoundsSnapshot | undefined => {
  if (
    !isFiniteNumber(west) ||
    !isFiniteNumber(south) ||
    !isFiniteNumber(east) ||
    !isFiniteNumber(north)
  ) {
    return undefined;
  }

  return [
    [west, south],
    [east, north],
  ];
};

const finiteField = (value: unknown, name: string): number | undefined => {
  const field = isRecord(value) ? value[name] : undefined;

  return isFiniteNumber(field) ? field : undefined;
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
