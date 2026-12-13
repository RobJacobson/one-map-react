import { Camera, Map as MaplibreMap } from "@maplibre/maplibre-react-native";
import type { ViewStateChangeEvent } from "@maplibre/maplibre-react-native";
import { forwardRef, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Platform } from "react-native";
import type { NativeSyntheticEvent } from "react-native";

import { useMapSession } from "../../facade/index.js";
import type { NativeAdapterLoad } from "../../facade/index.js";
import type { NativeMapProps } from "../../maplibre-native.js";
import { useNativeMapHandle } from "../index.js";
import { NativeMapHost } from "../shared-native/index.js";
import { moveEventFromNative, reportSettledMove } from "../shared/index.js";
import { withNativeMapPresentation } from "../shared/index.js";
import type { NativeCameraPresentationProps } from "../shared/index.js";
import { nativeBoundsInput, nativeClick } from "../shared/index.js";
import { useActiveCallbacks } from "../shared/index.js";
import { toFlatBounds } from "../shared/index.js";
import {
  toMaplibreInitialViewState,
  toMaplibreViewState,
} from "./convert-camera.js";
import { toMaplibreGestures } from "./convert-gestures.js";
import { createMaplibreMapRef } from "./map-ref.js";
import type { NativeAdvancedMapRef } from "./map-ref.js";
import {
  MaplibreSourceContext,
  createMaplibreSourceRegistry,
} from "./source-registry.js";
import { maplibreLightForNative } from "./style-roots.js";
import { useMaplibreMapStyle } from "./use-maplibre-map-style.js";

/** Maplibre-native map that renders MapLibre React Native `Map` with a `Camera` child. */
const MaplibreNativeMapImplementation = forwardRef<
  NativeAdvancedMapRef,
  NativeMapProps & NativeAdapterLoad & NativeCameraPresentationProps
>((props, ref) => {
  const mapStyle = useMaplibreMapStyle(props.mapStyle);
  validateMaplibreMapOptions(props);
  const { viewState } = props;
  if (viewState && props.locationOptions?.trackUserLocation) {
    throw new Error("Selected location follow conflicts with viewState.");
  }
  const {
    initialViewState,
    minZoom,
    maxZoom,
    maxBounds,
    cameraStop,
    style,
    onMove,
    onMoveStart,
    onMoveEnd,
    onClick,
    onLongPress,
    onMapLoad,
    onStyleLoad,
    onError,
    children,
  } = props;
  const cameraRef = useRef<ComponentRef<typeof Camera>>(null);
  const mapRef = useRef<ComponentRef<typeof MaplibreMap>>(null);
  const { getLoadedAttachment } = useMapSession();
  const sawMove = useRef(false);
  const [sources] = useState(createMaplibreSourceRegistry);
  const handle = useNativeMapHandle(ref, () =>
    createMaplibreMapRef(
      cameraRef,
      mapRef,
      (map) => getLoadedAttachment()?.map === map,
      sources
    )
  );
  // One settled native event can report several callbacks; an earlier one may unmount the map.
  const report = useActiveCallbacks({
    onMove,
    onMoveStart,
    onMoveEnd,
    onClick,
    onLongPress,
    onLoad: () => onMapLoad(handle),
    onStyleLoad,
    onStyleData: props.onStyleData,
    onError,
  });
  const gestures = toMaplibreGestures(props);

  const reportRegion = (
    event: NativeSyntheticEvent<ViewStateChangeEvent>,
    phase: "start" | "change" | "end"
  ) => {
    const nativeEvent = event.nativeEvent;
    const [longitude, latitude] = nativeEvent.center;
    const move = moveEventFromNative(
      longitude,
      latitude,
      nativeEvent.zoom,
      nativeEvent.bearing,
      nativeEvent.pitch,
      nativeEvent.userInteraction
    );

    if (phase === "start") {
      report.onMoveStart(move);
      return;
    }

    if (phase === "change") {
      sawMove.current = true;
      report.onMove(move, nativeEvent.bounds);
      return;
    }

    reportSettledMove(sawMove, move, report, nativeEvent.bounds);
  };
  const stop =
    cameraStop.kind === "apply"
      ? toMaplibreViewState(cameraStop.target)
      : {
          // iOS compares flattened padding values when clearing the old pose.
          padding: Platform.OS === "ios" ? cameraStop.padding : undefined,
        };
  // iOS needs an explicit duration to recognize an all-zero padding request.
  const duration = cameraStop.kind === "apply" && stop.padding ? 0 : undefined;
  const flatMaxBounds =
    maxBounds === undefined
      ? undefined
      : toFlatBounds(nativeBoundsInput(maxBounds));
  const { light: optionLight, ...options } = props.options ?? {};
  const light = maplibreLightForNative(props.light ?? optionLight, {
    omitUndefinedFields: true,
  });

  return (
    <NativeMapHost style={style} hostProps={props.hostProps}>
      <MaplibreSourceContext.Provider value={sources}>
        <MaplibreMap
          {...options}
          light={light}
          ref={mapRef}
          style={{ flex: 1 }}
          mapStyle={mapStyle}
          {...gestures}
          onDidFinishLoadingMap={report.onLoad}
          onDidFinishLoadingStyle={() => {
            report.onStyleLoad();
            report.onStyleData();
          }}
          onDidFailLoadingMap={() => report.onError({})}
          onRegionWillChange={
            onMoveStart ? (event) => reportRegion(event, "start") : undefined
          }
          onRegionIsChanging={(event) => reportRegion(event, "change")}
          onRegionDidChange={(event) => reportRegion(event, "end")}
          onPress={
            onClick
              ? (event) => report.onClick(pressEvent(event.nativeEvent))
              : undefined
          }
          onLongPress={
            onLongPress
              ? (event) => report.onLongPress(pressEvent(event.nativeEvent))
              : undefined
          }
        >
          <Camera
            ref={cameraRef}
            initialViewState={toMaplibreInitialViewState(initialViewState)}
            minZoom={minZoom}
            maxZoom={maxZoom}
            maxBounds={flatMaxBounds}
            {...props.locationOptions}
            {...stop}
            duration={duration}
          />
          {children}
        </MaplibreMap>
      </MaplibreSourceContext.Provider>
    </NativeMapHost>
  );
});
MaplibreNativeMapImplementation.displayName = "MaplibreNativeMapImplementation";

/** Rejects portable requests the selected MapLibre React Native map cannot honor. */
const validateMaplibreMapOptions = (
  props: Pick<NativeMapProps, "terrain" | "projection">
): void => {
  if (props.terrain !== null && props.terrain !== undefined) {
    throw new Error("Terrain is unsupported on MapLibre Native.");
  }
  if (props.projection === "globe") {
    throw new Error("Globe projection is unsupported on MapLibre Native.");
  }
};

const pressEvent = (nativeEvent: {
  readonly lngLat: readonly [number, number];
  readonly point: readonly [number, number];
  readonly features?: ReadonlyArray<object>;
}) => nativeClick(nativeEvent.lngLat, nativeEvent.point, nativeEvent.features);

const MaplibrePresentedMap = withNativeMapPresentation<
  NativeAdvancedMapRef,
  NativeMapProps & NativeAdapterLoad
>(MaplibreNativeMapImplementation);

/** Selected native map with a distinct attachment for each Android view type. */
export const MaplibreNativeMap = forwardRef<
  NativeAdvancedMapRef,
  NativeMapProps & NativeAdapterLoad
>((props, ref) => (
  <MaplibrePresentedMap
    // The SDK swaps the native map component only for Android texture views.
    key={
      Platform.OS === "android" && props.options?.androidView === "texture"
        ? "texture"
        : "surface"
    }
    {...props}
    ref={ref}
  />
));
MaplibreNativeMap.displayName = "MaplibreNativeMap";
