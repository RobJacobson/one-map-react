import type {
  FeatureIdentifier,
  FeatureState,
  FeatureStateValue,
} from "../../contracts/index.js";
import type { GeoJsonFeature, GeoJsonGeometry } from "../../contracts/index.js";
import { isRecord } from "./wrapper-values.js";

type MutableFeatureStateValue =
  | boolean
  | number
  | string
  | Array<MutableFeatureStateValue>
  | MutableFeatureState;

interface MutableFeatureState {
  [key: string]: MutableFeatureStateValue;
}

/**
 * Normalizes a wrapper query result into a feature array.
 *
 * RNMapbox returns feature collections and decodes Android bridge payloads
 * in its wrapper. MapLibre React Native returns feature arrays or collections.
 * An empty feature array is a successful empty result.
 *
 * @param value - Wrapper query result.
 * @param operation - Common method name for error messages.
 * @returns The features in backend order, duplicates preserved.
 * @throws When the result is absent, is not a feature container, is a
 * collection without a feature array, or contains an invalid feature.
 */
export const featuresFromWrapper = (
  value: unknown,
  operation: string
): ReadonlyArray<GeoJsonFeature> => {
  const features = featureArrayFromWrapper(value, operation);
  assertFeatures(features, operation);
  return features;
};

/**
 * Validates a feature identifier and returns a fresh single-read snapshot.
 *
 * @param identifier - Source, feature id, and optional source layer.
 * @returns A shallow snapshot of the validated identifier fields.
 * @throws When the source or a supplied source layer is not a nonempty
 * string, or the feature id is not a string or number.
 */
export const assertFeatureIdentifier = (
  identifier: unknown
): FeatureIdentifier => {
  if (!isNonArrayRecord(identifier)) {
    throw new Error(
      "A feature identifier must name a source with a nonempty string."
    );
  }

  const source = "source" in identifier ? identifier.source : undefined;

  if (typeof source !== "string" || source.length === 0) {
    throw new Error(
      "A feature identifier must name a source with a nonempty string."
    );
  }

  const id = "id" in identifier ? identifier.id : undefined;

  if (typeof id !== "string" && typeof id !== "number") {
    throw new Error("A feature identifier must carry a string or number id.");
  }

  const sourceLayer =
    "sourceLayer" in identifier ? identifier.sourceLayer : undefined;

  return sourceLayer === undefined
    ? { source, id }
    : { source, id, sourceLayer: requireSourceLayerName(sourceLayer) };
};

/**
 * Validates a supplied vector source layer name.
 *
 * @param sourceLayer - Layer name from a feature identifier or query.
 * @returns The exact layer name supplied by the caller.
 * @throws When the layer name is not a nonempty string.
 */
export const requireSourceLayerName = (sourceLayer: unknown): string => {
  if (typeof sourceLayer !== "string" || sourceLayer.length === 0) {
    throw new Error("sourceLayer must be a nonempty string.");
  }

  return sourceLayer;
};

/**
 * Validates and deep-copies feature state in a single pass before dispatch.
 *
 * The portable contract excludes `null`, `undefined`, and non-finite numbers
 * so every backend stores the same shape: MapLibre wrappers drop `null` keys
 * rather than storing them, and `undefined` never crosses a native bridge.
 * Each value is validated as it is copied, preventing second-read getter
 * bypasses while producing a mutable copy isolated from caller and SDK
 * mutations.
 *
 * @param state - State object to merge onto a feature.
 * @returns A validated mutable copy for the wrapper call.
 * @throws When `state` is not an object or any value is `null`, `undefined`,
 * a non-finite number, a sparse array hole, or a non-JSON primitive
 * (`bigint`, `function`, or `symbol`).
 */
export const copyValidatedFeatureState = (
  state: unknown
): MutableFeatureState => {
  if (!isNonArrayRecord(state)) {
    throw new Error("Feature state must be an object.");
  }

  return copyRecord(state);
};

/**
 * Normalizes a wrapper feature-state read.
 *
 * @param value - Wrapper state object, or `null`/`undefined` when the
 * feature has no state.
 * @returns The state object; `{}` when the feature has no state.
 * @throws When the wrapper returned a non-object or invalid state values.
 */
export const featureStateFromWrapper = (value: unknown): FeatureState => {
  if (value === null || value === undefined) {
    return {};
  }

  if (!isPlainStateRecord(value)) {
    throw new Error("Feature state must be an object.");
  }

  assertStateRecord(value);
  return value;
};

const featureArrayFromWrapper = (
  value: unknown,
  operation: string
): ReadonlyArray<unknown> => {
  if (value === undefined || value === null) {
    throw new Error(`${operation} returned no result.`);
  }

  if (Array.isArray(value)) {
    return value;
  }

  if (
    isRecord(value) &&
    "type" in value &&
    value.type === "FeatureCollection"
  ) {
    const features = "features" in value ? value.features : undefined;

    if (!Array.isArray(features)) {
      throw new Error(
        `${operation} returned a feature collection without a feature array.`
      );
    }

    return features;
  }

  throw new Error(
    `${operation} returned a result that is not a feature container.`
  );
};

function assertFeatures(
  features: ReadonlyArray<unknown>,
  operation: string
): asserts features is ReadonlyArray<GeoJsonFeature> {
  const index = firstInvalidArrayIndex(features, isFeature);

  if (index !== undefined) {
    throw new Error(
      `${operation} returned an invalid feature at index ${index}.`
    );
  }
}

const isFeature = (value: unknown): value is GeoJsonFeature => {
  if (
    !isNonArrayRecord(value) ||
    !("type" in value) ||
    value.type !== "Feature"
  ) {
    return false;
  }

  const id = "id" in value ? value.id : undefined;
  const source = "source" in value ? value.source : undefined;
  const sourceLayer = "sourceLayer" in value ? value.sourceLayer : undefined;
  const properties = "properties" in value ? value.properties : undefined;
  const geometry = "geometry" in value ? value.geometry : undefined;

  return (
    (id === undefined || typeof id === "string" || typeof id === "number") &&
    (source === undefined || typeof source === "string") &&
    (sourceLayer === undefined || typeof sourceLayer === "string") &&
    (properties === null ||
      properties === undefined ||
      isNonArrayRecord(properties)) &&
    isGeometry(geometry)
  );
};

const isGeometry = (value: unknown): value is GeoJsonGeometry => {
  if (
    !isNonArrayRecord(value) ||
    !("type" in value) ||
    typeof value.type !== "string"
  ) {
    return false;
  }

  const geometries = "geometries" in value ? value.geometries : undefined;

  return (
    geometries === undefined ||
    (Array.isArray(geometries) &&
      firstInvalidArrayIndex(geometries, isGeometry) === undefined)
  );
};

const firstInvalidArrayIndex = (
  values: ReadonlyArray<unknown>,
  isItem: (value: unknown) => boolean
): number | undefined => {
  for (let index = 0; index < values.length; index += 1) {
    if (!Object.hasOwn(values, index) || !isItem(values[index])) {
      return index;
    }
  }

  return undefined;
};

function assertStateRecord<Value extends object>(
  record: Value
): asserts record is Value & FeatureState {
  for (const key of Object.keys(record)) {
    const value = isRecord(record) ? record[key] : undefined;
    if (!isStateValue(value)) {
      throw invalidStateError(key);
    }
  }
}

const isPlainStateRecord = (value: unknown): value is object => {
  if (!isNonArrayRecord(value)) {
    return false;
  }

  // Accept plain bridge data even when its Object.prototype is from another realm.
  const prototype: unknown = Object.getPrototypeOf(value);

  return (
    prototype === null ||
    (isRecord(prototype) && Object.getPrototypeOf(prototype) === null)
  );
};

const isStateValue = (value: unknown): value is FeatureStateValue => {
  if (isStateScalar(value)) {
    return true;
  }

  if (Array.isArray(value)) {
    return firstInvalidArrayIndex(value, isStateValue) === undefined;
  }

  return isPlainStateRecord(value) && Object.values(value).every(isStateValue);
};

const isStateScalar = (value: unknown): value is boolean | number | string =>
  typeof value === "boolean" ||
  typeof value === "string" ||
  (typeof value === "number" && Number.isFinite(value));

const invalidStateError = (topKey: string): Error =>
  new Error(
    `Feature state key "${topKey}" must be JSON without null, undefined, or non-finite numbers.`
  );

const copyStateValue = (
  value: unknown,
  topKey: string
): MutableFeatureStateValue => {
  if (isStateScalar(value)) {
    return value;
  }

  if (Array.isArray(value)) {
    const { length } = value;
    const copied: Array<MutableFeatureStateValue> = [];

    // Array methods skip holes, and Object.hasOwn blocks inherited indices.
    for (let index = 0; index < length; index += 1) {
      if (!Object.hasOwn(value, index)) {
        throw invalidStateError(topKey);
      }

      copied.push(copyStateValue(value[index], topKey));
    }

    return copied;
  }

  if (isRecord(value)) {
    return copyRecord(value, topKey);
  }

  throw invalidStateError(topKey);
};

const copyRecord = <RecordValue extends object>(
  record: RecordValue,
  topKey?: string
): MutableFeatureState => {
  const copyEntry = ([key, value]: [string, unknown]): [
    string,
    MutableFeatureStateValue,
  ] => [key, copyStateValue(value, topKey ?? key)];
  return Object.fromEntries(Object.entries(record).map(copyEntry));
};

const isNonArrayRecord = (value: unknown): value is object =>
  isRecord(value) && !Array.isArray(value);
