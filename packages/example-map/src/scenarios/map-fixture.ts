import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import type { ViewState } from "one-map-react";

import fixture from "./map.json" with { type: "json" };
import type { SceneStyle } from "./scene-components.js";

// These readers run while the module loads, so they stay above the exports.
type FixtureLayer = Omit<
  Extract<SceneStyle["layers"][number], { type: "background" }>,
  "type"
> & { readonly type: string };

const styleDocument = (style: {
  readonly version: number;
  readonly sources: SceneStyle["sources"];
  readonly layers: Array<FixtureLayer>;
}): SceneStyle => {
  if (style.version !== 8) {
    throw new Error("Fixture style version must be 8.");
  }

  return {
    version: 8,
    sources: style.sources,
    layers: style.layers.map(backgroundLayer),
  };
};

const backgroundLayer = (layer: FixtureLayer): SceneStyle["layers"][number] => {
  if (layer.type !== "background") {
    throw new Error("Fixture style layer must be a background.");
  }
  return { ...layer, type: layer.type };
};

interface FixtureFeature {
  type: string;
  geometry: { type: string; coordinates: Array<number> | Array<Array<number>> };
  properties: Feature["properties"];
}

const fixtureFeature = (
  feature: FixtureFeature
): Feature<LineString | Point> => {
  if (feature.type !== "Feature") {
    throw new Error("Fixture route entries must be Features.");
  }
  const { type, coordinates } = feature.geometry;
  if (
    type === "Point" &&
    coordinates.every((member) => typeof member === "number")
  ) {
    return { ...feature, type: "Feature", geometry: { type, coordinates } };
  }
  if (type === "LineString" && coordinates.every(Array.isArray)) {
    return { ...feature, type: "Feature", geometry: { type, coordinates } };
  }
  throw new Error("Fixture entries must have Point or LineString geometry.");
};

const featureCollection = (data: {
  readonly type: string;
  readonly features: Array<FixtureFeature>;
}): FeatureCollection => {
  if (data.type !== "FeatureCollection") {
    throw new Error("Fixture routes must be a FeatureCollection.");
  }

  return {
    ...data,
    type: "FeatureCollection",
    features: data.features.map(fixtureFeature),
  };
};

/** Local empty style from `map.json`, checked as a style document. */
export const emptyStyle = styleDocument(fixture.emptyStyle);

/** Replacement style from `map.json`, checked as a style document. */
export const replacementStyle = styleDocument(fixture.replacementStyle);

/** Empty style for the TF06 queries scene from `map.json`. */
export const queriesStyle = styleDocument(fixture.queriesStyle);

/** Seattle camera from `map.json`. */
export const initialViewState: ViewState = fixture.initialViewState;

/** Route FeatureCollection from `map.json`. */
export const routes = featureCollection(fixture.routes);

/**
 * TF06 routes with numeric tile ids: north 1, south 2, and off-screen 3.
 * Numeric ids survive the pinned SDKs' GeoJSON-to-vector-tile conversion.
 */
const withNumericTileId = (
  feature: FeatureCollection["features"][number],
  index: number
): FeatureCollection["features"][number] => ({
  ...feature,
  id: index + 1,
});

export const queryRoutes: FeatureCollection = {
  ...routes,
  features: routes.features.map(withNumericTileId),
};

/** Point FeatureCollection from `map.json` with a `label` property. */
export const markers = featureCollection(fixture.markers);

/** Numeric-id points from `map.json` dense enough to cluster at zoom 11. */
export const clusteredPoints = featureCollection(fixture.clusteredPoints);

/**
 * Tags features so a scene can observe which source revision reached the renderer.
 *
 * @param sourceRevision - Revision of the current source data.
 * @returns A feature mapper that preserves existing properties.
 */
export const reviseFeature =
  (sourceRevision: number): ((feature: GeoJSON.Feature) => GeoJSON.Feature) =>
  (feature: GeoJSON.Feature): GeoJSON.Feature => ({
    ...feature,
    properties: {
      ...feature.properties,
      __oneMapSourceRevision: sourceRevision,
    },
  });
