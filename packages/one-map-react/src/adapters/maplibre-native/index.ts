import type { NativeComponents } from "../../facade/index.js";
import { MaplibreNativeImages } from "./MaplibreNativeImages.js";
import { MaplibreNativeLayer } from "./MaplibreNativeLayer.js";
import { MaplibreNativeSource } from "./MaplibreNativeSource.js";
import { maplibreNativeUI } from "./MaplibreNativeUI.js";

/** Selects maplibre-native and translates MapLibre React Native components. */
export const nativeComponents = {
  backend: "maplibre-native",
  Source: MaplibreNativeSource,
  Layer: MaplibreNativeLayer,
  ...maplibreNativeUI,
  Images: MaplibreNativeImages,
} satisfies NativeComponents;

export {
  toMaplibreCommand,
  toMaplibreFitBoundsOptions,
  toMaplibreInitialViewState,
  toMaplibreViewState,
} from "./convert-camera.js";
export { toMaplibreGestures } from "./convert-gestures.js";
export {
  toMaplibreFilter,
  toMaplibreRenderedQueryOptions,
  toMaplibreSourceQueryOptions,
} from "./convert-query.js";
export { createMaplibreFeatureStateMethods } from "./feature-state-methods.js";
export { MaplibreNativeImages } from "./MaplibreNativeImages.js";
export type { NativeLayerProps } from "./MaplibreNativeLayer.js";
export { MaplibreNativeLayer } from "./MaplibreNativeLayer.js";
export { MaplibreNativeMap } from "./MaplibreNativeMap.js";
export { MaplibreNativeSource } from "./MaplibreNativeSource.js";
export {
  Callout,
  LayerAnnotation,
  maplibreNativeUI,
  MarkerView,
  ViewAnnotation,
} from "./MaplibreNativeUI.js";
export type { NativeAdvancedMapRef } from "./map-ref.js";
export { createMaplibreMapRef } from "./map-ref.js";
export type {
  MaplibreNativeSourceRef,
  MaplibreSourceRegistry,
} from "./source-registry.js";
export {
  createMaplibreSourceRegistry,
  MaplibreSourceContext,
  requireMaplibreSource,
} from "./source-registry.js";
export {
  assertMaplibreExpressions,
  assertMaplibreLayerStyle,
  assertMaplibreStyleRoots,
  maplibreLightForNative,
  maplibreStyleForNative,
} from "./style-roots.js";
export { useMaplibreMapStyle } from "./use-maplibre-map-style.js";
