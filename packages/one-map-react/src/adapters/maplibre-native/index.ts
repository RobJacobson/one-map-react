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

export type { NativeLayerProps } from "./MaplibreNativeLayer.js";
export { MaplibreNativeLayer } from "./MaplibreNativeLayer.js";
export { MaplibreNativeMap } from "./MaplibreNativeMap.js";
export {
  Callout,
  LayerAnnotation,
  maplibreNativeUI,
  MarkerView,
  ViewAnnotation,
} from "./MaplibreNativeUI.js";
export type { NativeAdvancedMapRef } from "./map-ref.js";
export { maplibreLightForNative } from "./style-roots.js";
export { useMaplibreMapStyle } from "./use-maplibre-map-style.js";
