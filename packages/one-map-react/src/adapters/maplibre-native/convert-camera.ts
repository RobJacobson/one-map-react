import type {
  CameraAnimationOptions,
  CameraBoundsOptions,
  CameraOptions,
  CameraRef,
  InitialViewState,
} from "@maplibre/maplibre-react-native";

import type {
  NativeCameraCommand,
  NativeCameraTarget,
  NativeFitBoundsOptions,
  NativeInitialViewState,
} from "../../contracts/index.js";
import {
  nativeCameraCenter,
  nativeInitialCamera,
  nativeInitialFit,
  rejectNativeFitBoundsMaxZoom,
} from "../shared/index.js";
import { nativeBoundsInput } from "../shared/index.js";
import {
  lngLatFromWrapper,
  normalizePadding,
  rejectNativeEasing,
  toFlatBounds,
} from "../shared/index.js";

/**
 * Converts initial or controlled camera fields into MapLibre Native props.
 *
 * @param viewState - Camera supplied by React.
 * @returns MapLibre center, zoom, bearing, and pitch.
 */
export const toMaplibreViewState = (
  viewState: NativeCameraTarget
): Exclude<InitialViewState, CameraBoundsOptions> => {
  const center = nativeCameraCenter(viewState);
  const camera: CameraOptions = {
    zoom: viewState.zoom,
    bearing: toMaplibreDeclarativeBearing(viewState.bearing),
    pitch: viewState.pitch,
  };
  if (viewState.padding !== undefined) {
    camera.padding = normalizePadding(viewState.padding);
  }
  return center === undefined ? camera : { center, ...camera };
};

/**
 * Converts the initial camera into a bounds fit or a centered view.
 *
 * @param viewState - Initial camera supplied by React.
 * @returns MapLibre initial camera props.
 * @throws When the coordinates are invalid or the fit options are unsupported.
 */
export const toMaplibreInitialViewState = (
  viewState: NativeInitialViewState = {}
): InitialViewState => {
  if (viewState.bounds !== undefined) {
    const fit = nativeInitialFit(viewState);
    const options = toMaplibreFitBoundsOptions({
      ...fit,
      bearing: toMaplibreDeclarativeBearing(fit.bearing),
    });
    return {
      bounds: toFlatBounds(nativeBoundsInput(viewState.bounds)),
      ...options,
    };
  }
  return toMaplibreViewState(nativeInitialCamera(viewState));
};

/**
 * Converts a command into MapLibre Native camera fields.
 *
 * Named methods add their own easing. This object does not include an easing
 * function.
 *
 * @param options - Partial camera target.
 * @returns Center, zoom, bearing, pitch, padding, and duration that were set.
 * @throws When `easing` is a function.
 */
export const toMaplibreCommand = (
  options: NativeCameraCommand
): Omit<Parameters<CameraRef["easeTo"]>[0], "easing"> => {
  rejectNativeEasing(options.easing);

  const camera: Pick<Parameters<CameraRef["easeTo"]>[0], "center" | "zoom"> =
    {};
  if (options.center !== undefined) {
    camera.center = lngLatFromWrapper(options.center);
  }
  if (options.zoom !== undefined) {
    camera.zoom = options.zoom;
  }
  return { ...camera, ...toMaplibreMovementOptions(options) };
};

/**
 * Converts fit options into MapLibre Native `fitBounds` options.
 *
 * The wrapper's `fitBounds` selects flight when easing is omitted.
 *
 * @param options - Fit options.
 * @returns Padding, duration, bearing, and pitch that were set.
 * @throws When `easing` is a function or `maxZoom` is supplied.
 */
export const toMaplibreFitBoundsOptions = (
  options: NativeFitBoundsOptions = {}
): MaplibreMovementOptions => {
  rejectNativeFitBoundsMaxZoom(options.maxZoom);
  rejectNativeEasing(options.easing);

  return toMaplibreMovementOptions(options);
};

type MaplibreMovementOptions = Pick<
  CameraOptions & CameraAnimationOptions,
  "bearing" | "pitch" | "padding" | "duration"
>;

// The pinned iOS component treats -1 as omitted in initialViewState and stop.
const toMaplibreDeclarativeBearing = (bearing: number | undefined) =>
  bearing === -1 ? 359 : bearing;

const toMaplibreMovementOptions = (
  options: Pick<
    NativeFitBoundsOptions,
    "bearing" | "pitch" | "padding" | "duration"
  >
): MaplibreMovementOptions => {
  const movement: MaplibreMovementOptions = {};
  if (options.bearing !== undefined) {
    movement.bearing = options.bearing;
  }
  if (options.pitch !== undefined) {
    movement.pitch = options.pitch;
  }
  if (options.padding !== undefined) {
    movement.padding = normalizePadding(options.padding);
  }
  if (options.duration !== undefined) {
    movement.duration = options.duration;
  }
  return movement;
};
