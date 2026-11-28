import {
  Callout,
  LayerAnnotation,
  Marker as NativeMarker,
  ViewAnnotation,
  type ViewAnnotationRef,
} from "@maplibre/maplibre-react-native";
import {
  type ComponentProps,
  forwardRef,
  type ReactElement,
  useRef,
} from "react";

import type { MarkerRef } from "../../contracts/ui-types.js";
import {
  createNativeUI,
  type NativeAnnotationHostProps,
  useNativeAnnotationRefresh,
} from "../shared/native-ui.js";
import { useActiveCallback } from "../shared/use-active-callback.js";
import {
  lngLatFromWrapper,
  pointFromWrapper,
} from "../shared/wrapper-values.js";

type AnnotationEvent = Parameters<
  NonNullable<ComponentProps<typeof ViewAnnotation>["onPress"]>
>[0];

const MaplibreAnnotationHost = forwardRef<MarkerRef, NativeAnnotationHostProps>(
  (props, ref): ReactElement => {
    const annotationRef = useRef<ViewAnnotationRef>(null);
    const click = useActiveCallback((event: AnnotationEvent) => {
      props.onClick?.({
        lngLat: lngLatFromWrapper(event.nativeEvent.lngLat),
        point: pointFromWrapper(event.nativeEvent.point),
      });
    });

    useNativeAnnotationRefresh(ref, annotationRef, "MapLibre");

    return (
      <ViewAnnotation
        ref={annotationRef}
        id={props.id}
        lngLat={[props.lngLat[0], props.lngLat[1]]}
        anchor={props.anchor}
        offset={[props.offset[0], props.offset[1]]}
        onPress={(event: AnnotationEvent) => {
          event.stopPropagation();
          click(event);
        }}
      >
        {props.children}
      </ViewAnnotation>
    );
  }
);

/** Native MapLibre annotations and controls used by the selected adapter. */
export const maplibreNativeUI = createNativeUI(MaplibreAnnotationHost);

/** Direct live native marker, including animatable-ref access. */
export const MarkerView = NativeMarker;
export { Callout, LayerAnnotation, ViewAnnotation };
