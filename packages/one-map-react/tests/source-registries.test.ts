import { expect, test } from "vite-plus/test";

import { createGeoJsonSourceRegistry } from "../src/adapters/mapbox-native/geojson-source-registry.js";
import {
  createMaplibreSourceRegistry,
  requireMaplibreSource,
} from "../src/adapters/maplibre-native/source-registry.js";
import type { MaplibreNativeSourceRef } from "../src/adapters/maplibre-native/source-registry.js";
import type { NativeSourceRegistry } from "../src/adapters/shared/index.js";

const unused = (): never => {
  throw new Error("Registry fixture methods are not expected to run.");
};

const shapeRef = () => ({
  getClusterExpansionZoom: unused,
  getClusterChildren: unused,
  getClusterLeaves: unused,
});

const geoJsonRef = () => ({
  ...shapeRef(),
  getData: unused,
  getFeatureState: unused,
  setFeatureState: unused,
  removeFeatureState: unused,
});

const vectorRef = () => ({
  querySourceFeatures: unused,
  getFeatureState: unused,
  setFeatureState: unused,
  removeFeatureState: unused,
});

const checkReplacement = <Source, GeoJsonRef>(
  registry: NativeSourceRegistry<Source, GeoJsonRef>,
  source: Source,
  ref: GeoJsonRef
) => {
  // Reusing the getter and ref makes registration identity the only difference.
  const read = () => source;
  registry.register("other", read);
  const oldCleanup = registry.register("routes", read);
  const oldOwner = registry.getGeoJsonOwner("routes");
  expect(oldOwner?.()).toBe(ref);

  const cleanup = registry.register("routes", read);
  const owner = registry.getGeoJsonOwner("routes");
  expect(owner).not.toBe(oldOwner);
  expect(() => oldOwner?.()).toThrow("no longer mounted");
  oldCleanup();
  expect(owner?.()).toBe(ref);
  expect(registry.get("routes")).toBe(source);

  cleanup();
  expect(() => owner?.()).toThrow("no longer mounted");
  expect(registry.get("routes")).toBeUndefined();
  expect(registry.get("other")).toBe(source);
};

test("RNMapbox replacement invalidates only the old registration", () => {
  const ref = shapeRef();
  checkReplacement(createGeoJsonSourceRegistry(), ref, ref);
});

test("MapLibre replacement invalidates only the old registration", () => {
  const entry = {
    kind: "geojson",
    ref: geoJsonRef(),
  } satisfies MaplibreNativeSourceRef;
  checkReplacement(createMaplibreSourceRegistry(), entry, entry.ref);
});

test("RNMapbox cluster lookup and captured owner track ref refresh, detachment and restoration", () => {
  const registry = createGeoJsonSourceRegistry();
  let ref: ReturnType<typeof shapeRef> | null = shapeRef();
  registry.register("routes", () => ref);
  const owner = registry.getGeoJsonOwner("routes");
  expect(owner?.()).toBe(ref);
  ref = shapeRef();
  expect(registry.getGeoJsonOwner("routes")).toBe(owner);
  expect(owner?.()).toBe(ref);
  ref = null;
  expect(registry.getGeoJsonOwner("routes")).toBeUndefined();
  expect(() => owner?.()).toThrow("no longer mounted");
  ref = shapeRef();
  expect(registry.getGeoJsonOwner("routes")).toBe(owner);
  expect(owner?.()).toBe(ref);
});

test("MapLibre cluster lookup and captured owner track the current source family and ref", () => {
  const registry = createMaplibreSourceRegistry();
  let entry: MaplibreNativeSourceRef | undefined = {
    kind: "geojson",
    ref: geoJsonRef(),
  };
  registry.register("routes", () => entry);
  const owner = registry.getGeoJsonOwner("routes");
  expect(owner?.()).toBe(entry.ref);
  expect(requireMaplibreSource(registry, "routes")).toBe(entry);
  entry = { kind: "vector", ref: vectorRef() };
  expect(registry.getGeoJsonOwner("routes")).toBeUndefined();
  expect(() => owner?.()).toThrow("no longer mounted");
  expect(requireMaplibreSource(registry, "routes")).toBe(entry);
  entry = undefined;
  expect(registry.getGeoJsonOwner("routes")).toBeUndefined();
  expect(() => owner?.()).toThrow("no longer mounted");
  expect(() => requireMaplibreSource(registry, "routes")).toThrow(
    "not a mounted"
  );
  entry = { kind: "geojson", ref: geoJsonRef() };
  expect(registry.getGeoJsonOwner("routes")).toBe(owner);
  expect(owner?.()).toBe(entry.ref);
  expect(requireMaplibreSource(registry, "routes")).toBe(entry);
});
