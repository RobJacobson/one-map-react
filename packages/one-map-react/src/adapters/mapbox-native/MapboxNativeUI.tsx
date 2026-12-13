import {
  Annotation as WrapperAnnotation,
  Callout as WrapperCallout,
  MarkerView as WrapperMarkerView,
  PointAnnotation as WrapperPointAnnotation,
} from "@rnmapbox/maps";
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, ReactElement } from "react";
import { Platform, View } from "react-native";
import type { LayoutChangeEvent } from "react-native";

import type { MarkerEvent, MarkerRef } from "../../contracts/index.js";
import { anchorFraction } from "../shared-native/index.js";
import {
  createNativeUI,
  useNativeAnnotationRefresh,
} from "../shared-native/index.js";
import type { NativeAnnotationHostProps } from "../shared-native/index.js";
import { useActiveCallback } from "../shared/index.js";
import {
  isRecord,
  lngLatFromWrapper,
  pointFromWrapper,
  updateLayoutSize,
} from "../shared/index.js";

type AnnotationEvent = Parameters<
  NonNullable<ComponentProps<typeof WrapperPointAnnotation>["onSelected"]>
>[0];

const MapboxAnnotationHost = forwardRef<MarkerRef, NativeAnnotationHostProps>(
  (props, ref): ReactElement => {
    const { onClick } = props;
    const isInteractive = onClick !== undefined;
    const [isListening, setListening] = useState(isInteractive);
    const activate = useActiveCallback(
      (event: AnnotationEvent, isDeselection = false): void => {
        if (!onClick || (isDeselection && !wasDeselectedByTap(event))) {
          return;
        }
        onClick(normalizeAnnotationEvent(event));
      }
    );
    const annotationRef =
      useRef<InstanceType<typeof WrapperPointAnnotation>>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const fraction = anchorFraction(props.anchor);
    const horizontal = Math.abs(props.offset[0]);
    const vertical = Math.abs(props.offset[1]);
    const width = size.width + horizontal * 2;
    const height = size.height + vertical * 2;
    const anchor = {
      x:
        width > 0
          ? (fraction[0] * size.width + horizontal) / width
          : fraction[0],
      y:
        height > 0
          ? (fraction[1] * size.height + vertical) / height
          : fraction[1],
    };

    useNativeAnnotationRefresh(ref, annotationRef, "RNMapbox");

    useLayoutEffect(() => {
      // shortcut: copy-prop useLayoutEffect keeps listener attachment on the
      // committed interactive flag because PointAnnotation class handlers can
      // read props from a suspended render.
      // Trigger: PointAnnotation may bind handlers from an uncommitted render.
      // Removal: when the wrapper exposes a committed-only selection API.
      // eslint-disable-next-line react/set-state-in-effect -- PointAnnotation's class handlers can read props from a suspended render, so only a committed update changes listener attachment.
      setListening(isInteractive);
    }, [isInteractive]);

    const measure = (event: LayoutChangeEvent): void => {
      const { width, height } = event.nativeEvent.layout;
      setSize((previous) => updateLayoutSize(previous, width, height));
    };
    const content = (
      <View
        collapsable={false}
        style={{
          // Symmetric anchor padding plus directional content padding moves hit bounds too.
          paddingLeft: Math.max(0, props.offset[0] * 2),
          paddingRight: Math.max(0, -props.offset[0] * 2),
          paddingTop: Math.max(0, props.offset[1] * 2),
          paddingBottom: Math.max(0, -props.offset[1] * 2),
        }}
      >
        <View collapsable={false} onLayout={measure}>
          {props.children}
        </View>
      </View>
    );
    return (
      <WrapperPointAnnotation
        ref={annotationRef}
        id={props.id}
        coordinate={[props.lngLat[0], props.lngLat[1]]}
        anchor={anchor}
        onSelected={isListening ? activate : undefined}
        onDeselected={
          isListening
            ? (event: AnnotationEvent) => activate(event, true)
            : undefined
        }
      >
        {content}
      </WrapperPointAnnotation>
    );
  }
);
MapboxAnnotationHost.displayName = "MapboxAnnotationHost";

/** Native Mapbox annotations and controls used by the selected adapter. */
export const mapboxNativeUI = createNativeUI(MapboxAnnotationHost);

/** Direct live native marker, including wrapper-specific collision options. */
export const MarkerView: typeof WrapperMarkerView = WrapperMarkerView;
/** Direct snapshot annotation, selection, callout, and native drag facilities. */
export const PointAnnotation = WrapperPointAnnotation;
/** Native annotation callout content. */
export const Callout = WrapperCallout;
/** Native layer annotation for animated and rotated marker imagery. */
export const Annotation = WrapperAnnotation;

const wasDeselectedByTap = (event: AnnotationEvent): boolean => {
  const properties: unknown = event.properties;
  return (
    isRecord(properties) &&
    "deselectedByTap" in properties &&
    properties.deselectedByTap === true
  );
};

const normalizeAnnotationEvent = (event: AnnotationEvent): MarkerEvent => {
  const lngLat = lngLatFromWrapper(event.geometry.coordinates);
  // Pinned RNMapbox iOS reports window coordinates for annotation screen points.
  if (Platform.OS === "ios") {
    return { lngLat };
  }
  return {
    lngLat,
    point: pointFromWrapper({
      x: event.properties.screenPointX,
      y: event.properties.screenPointY,
    }),
  };
};
