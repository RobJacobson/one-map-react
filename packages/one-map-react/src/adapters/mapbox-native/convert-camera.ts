import type { CameraBounds, CameraStop } from "@rnmapbox/maps";

import type { ZoomToOptions } from "../../contracts/index.js";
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
} from "../shared/index.js";
import type { NativeBoundsSnapshot } from "../shared/index.js";

/**
 * Converts shared camera fields into RNMapbox `Camera.defaultSettings`.
 *
 * @param viewState - Shared camera fields.
 * @returns RNMapbox center, zoom, heading, and pitch.
 */
export const toRnmapboxDefaultSettings = (
  viewState: NativeInitialViewState = {}
): CameraStop => {
  if (viewState.bounds !== undefined) {
    return {
      ...toRnmapboxFitBoundsStop(
        nativeBoundsInput(viewState.bounds),
        nativeInitialFit(viewState)
      ),
      animationMode: "none",
      animationDuration: 0,
    };
  }
  return toRnmapboxViewState(nativeInitialCamera(viewState));
};

const toRnmapboxViewState = (viewState: NativeCameraTarget): CameraStop => {
  const stop: CameraStop = {
    centerCoordinate: nativeCameraCenter(viewState),
    zoomLevel: viewState.zoom,
    heading: viewState.bearing,
    pitch: viewState.pitch,
  };
  if (viewState.padding !== undefined) {
    stop.padding = toRnmapboxPadding(viewState.padding);
  }
  return stop;
};

/**
 * Converts a controlled view into RNMapbox camera props.
 *
 * `animationMode` is `none` so the update does not use Android's default
 * ease or iOS's default flight. This writes the React camera onto the
 * wrapper. It does not by itself prove that an unaccepted gesture returns.
 *
 * @param viewState - Camera supplied by React.
 * @returns RNMapbox center, zoom, heading, pitch, and a non-animated update.
 */
export const toRnmapboxControlledCamera = (
  viewState: NativeCameraTarget
): CameraStop => ({
  ...toRnmapboxViewState(viewState),
  animationDuration: 0,
  animationMode: "none",
});

/**
 * Converts bounds to RNMapbox `{ sw, ne }`.
 *
 * @param bounds - Owned, normalized southwest then northeast corners.
 * @returns The same corners named for RNMapbox.
 */
export const toRnmapboxCornerBounds = ([
  southwest,
  northeast,
]: NativeBoundsSnapshot): CameraBounds => ({ sw: southwest, ne: northeast });

/**
 * Converts RNMapbox padding fields from a shared padding value.
 *
 * @param padding - Partial padding or one number for every side.
 * @returns `paddingTop`, `paddingRight`, `paddingBottom`, and `paddingLeft`.
 */
const toRnmapboxPadding = (padding?: PaddingOrNumber) => {
  const sides = normalizePadding(padding);

  return {
    paddingTop: sides.top,
    paddingRight: sides.right,
    paddingBottom: sides.bottom,
    paddingLeft: sides.left,
  };
};

/**
 * Converts a camera command into an RNMapbox stop.
 *
 * Explicit animationMode avoids Android's default ease for flight commands.
 *
 * @param options - Partial camera target.
 * @param animationMode - Explicit RNMapbox movement. `none` is a jump.
 * @returns An RNMapbox camera stop. An easing function is rejected.
 * @throws When `options.easing` is set.
 */
export const toRnmapboxStop = (
  options: NativeCameraCommand,
  animationMode: "flyTo" | "easeTo" | "none"
): CameraStop => {
  rejectNativeEasing(options.easing);

  const stop: CameraStop = { type: "CameraStop" };
  if (options.center !== undefined) {
    stop.centerCoordinate = lngLatFromWrapper(options.center);
  }
  if (options.zoom !== undefined) {
    stop.zoomLevel = options.zoom;
  }
  return { ...stop, ...toRnmapboxMovementOptions(options), animationMode };
};

/**
 * Converts `fitBounds` into an RNMapbox ease stop.
 *
 * The wrapper's own `fitBounds` also eases. Building the stop here keeps
 * `animationMode` explicit.
 *
 * @param bounds - Normalized southwest then northeast corners.
 * @param options - Padding, duration, bearing, and pitch.
 * @returns An RNMapbox camera stop with `animationMode: "easeTo"`.
 * @throws When `easing` is set or `maxZoom` is supplied.
 */
export const toRnmapboxFitBoundsStop = (
  bounds: NativeBoundsSnapshot,
  options: NativeFitBoundsOptions = {}
): CameraStop => {
  rejectNativeFitBoundsMaxZoom(options.maxZoom);
  rejectNativeEasing(options.easing);

  return {
    type: "CameraStop",
    bounds: toRnmapboxCornerBounds(bounds),
    ...toRnmapboxMovementOptions(options),
    animationMode: "easeTo",
  };
};

/**
 * Converts `zoomTo` into an RNMapbox stop.
 *
 * Duration `0` uses `animationMode: "none"`. Any other duration, including an
 * omitted duration, uses `easeTo`. The wrapper's `zoomTo` helper uses flight,
 * which is not this command.
 *
 * @param zoom - Target zoom.
 * @param options - Duration and easing.
 * @returns An RNMapbox camera stop.
 * @throws When `easing` is set.
 */
export const toRnmapboxZoomStop = (
  zoom: number,
  { easing, duration }: ZoomToOptions = {}
): CameraStop =>
  toRnmapboxStop(
    { zoom, duration, easing },
    duration === 0 ? "none" : "easeTo"
  );

type RnmapboxMovementOptions = Pick<
  CameraStop,
  "heading" | "pitch" | "padding" | "animationDuration"
>;

const toRnmapboxMovementOptions = (
  options: Pick<
    NativeFitBoundsOptions,
    "bearing" | "pitch" | "padding" | "duration"
  >
): RnmapboxMovementOptions => {
  const movement: RnmapboxMovementOptions = {};
  if (options.bearing !== undefined) {
    movement.heading = options.bearing;
  }
  if (options.pitch !== undefined) {
    movement.pitch = options.pitch;
  }
  if (options.padding !== undefined) {
    movement.padding = toRnmapboxPadding(options.padding);
  }
  if (options.duration !== undefined) {
    movement.animationDuration = options.duration;
  }
  return movement;
};

type PaddingOrNumber = Parameters<typeof normalizePadding>[0];
