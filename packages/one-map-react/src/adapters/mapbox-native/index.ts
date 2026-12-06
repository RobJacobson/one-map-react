import type { NativeComponents } from "../../facade/index.js";
import { MapboxNativeImages } from "./MapboxNativeImages.js";
import { MapboxNativeLayer } from "./MapboxNativeLayer.js";
import { MapboxNativeSource } from "./MapboxNativeSource.js";
import { mapboxNativeUI } from "./MapboxNativeUI.js";

/** Selects mapbox-native and translates RNMapbox components. */
export const nativeComponents = {
  backend: "mapbox-native",
  Source: MapboxNativeSource,
  Layer: MapboxNativeLayer,
  ...mapboxNativeUI,
  Images: MapboxNativeImages,
} satisfies NativeComponents;

export { CameraGestureObserver } from "@rnmapbox/maps";

export {
  toRnmapboxControlledCamera,
  toRnmapboxCornerBounds,
  toRnmapboxDefaultSettings,
  toRnmapboxFitBoundsStop,
  toRnmapboxPadding,
  toRnmapboxStop,
  toRnmapboxZoomStop,
} from "./convert-camera.js";
export {
  clickEventFromRnmapbox,
  moveEventFromRnmapbox,
} from "./convert-move-event.js";
export {
  toRnmapboxClusterFeature,
  toRnmapboxRect,
  toRnmapboxRenderedQueryArgs,
  toRnmapboxSourceQueryArgs,
} from "./convert-query.js";
export { createMapboxFeatureStateMethods } from "./feature-state-methods.js";
export type { GeoJsonSourceRegistry } from "./geojson-source-registry.js";
export {
  createGeoJsonSourceRegistry,
  GeoJsonSourceContext,
} from "./geojson-source-registry.js";
export type { GestureSettings } from "./MapboxGestureSettings.js";
export {
  MapboxGestureSettings,
  useRnmapboxGestures,
} from "./MapboxGestureSettings.js";
export { MapboxNativeImages } from "./MapboxNativeImages.js";
export { MapboxNativeLayer } from "./MapboxNativeLayer.js";
export { MapboxNativeMap } from "./MapboxNativeMap.js";
export { MapboxNativeSource } from "./MapboxNativeSource.js";
export {
  Annotation,
  Callout,
  mapboxNativeUI,
  MarkerView,
  PointAnnotation,
} from "./MapboxNativeUI.js";
export type {
  NativeAdvancedMapRef,
  RnmapboxCameraAttachment,
} from "./map-ref.js";
export { createMapboxMapRef } from "./map-ref.js";
export {
  boundsFromRnmapboxVisible,
  normalizeElevation,
} from "./map-results.js";
export { toRnmapboxStyleProps } from "./style-props.js";
export { useMapboxScalePosition } from "./use-mapbox-scale-position.js";
