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

export type { GestureSettings } from "./MapboxGestureSettings.js";
export { MapboxGestureSettings } from "./MapboxGestureSettings.js";
export { MapboxNativeLayer } from "./MapboxNativeLayer.js";
export { MapboxNativeMap } from "./MapboxNativeMap.js";
export {
  Annotation,
  Callout,
  mapboxNativeUI,
  MarkerView,
  PointAnnotation,
} from "./MapboxNativeUI.js";
export type { NativeAdvancedMapRef } from "./map-ref.js";
