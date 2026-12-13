import type { MapProps as MaplibreMapProps } from "@maplibre/maplibre-react-native";

import { normalizeNativeGestures } from "../native-gestures.js";
import type { NativeGestureSelection } from "../native-gestures.js";

type MaplibreGestureProps = Pick<
  MaplibreMapProps,
  | "dragPan"
  | "touchZoom"
  | "touchRotate"
  | "touchPitch"
  | "doubleTapZoom"
  | "doubleTapHoldZoom"
>;

/**
 * Maps portable gestures onto MapLibre React Native map props.
 *
 * `doubleTapZoom` and `doubleTapHoldZoom` are passed together, including
 * beside `touchZoom: false`. iOS enables that recognizer on its own. Android
 * SDK 13.6.1 still requires zoom gestures, so a double tap does not zoom
 * there while pinch zoom is off.
 *
 * @param selection - Portable gesture flags.
 * @returns Drag, pinch, rotate, pitch, and double-tap props that were set.
 */
export const toMaplibreGestures = (
  selection: NativeGestureSelection
): MaplibreGestureProps => {
  const { dragPan, touchZoom, touchRotate, touchPitch, doubleTapZoom } =
    normalizeNativeGestures(selection);

  const props: MaplibreGestureProps = {};
  if (dragPan !== undefined) {
    props.dragPan = dragPan;
  }
  if (touchZoom !== undefined) {
    props.touchZoom = touchZoom;
  }
  if (touchRotate !== undefined) {
    props.touchRotate = touchRotate;
  }
  if (touchPitch !== undefined) {
    props.touchPitch = touchPitch;
  }
  if (doubleTapZoom !== undefined) {
    props.doubleTapZoom = doubleTapZoom;
    props.doubleTapHoldZoom = doubleTapZoom;
  }
  return props;
};
