import { Layer as MaplibreLayer } from "@maplibre/maplibre-react-native";
import type { ComponentProps, ReactElement } from "react";

import type { LayerProps } from "../../contracts/index.js";
import { useLayerOptions } from "../../facade/index.js";
import { omitUndefinedFields } from "../shared/index.js";
import { assertMaplibreLayerStyle } from "./style-roots.js";

/** Style-spec and SDK-specific options for a MapLibre React Native Layer. */
export type NativeLayerProps =
  | LayerProps
  | ComponentProps<typeof MaplibreLayer>;

/**
 * Renders a MapLibre layer using both portable and wrapper style fields.
 *
 * @param props - Layer style, placement, and any source injected by its parent.
 * @returns The selected wrapper's layer.
 * @throws When a creation option changes or a layer field or expression is unsupported.
 */
export const MaplibreNativeLayer = (props: NativeLayerProps): ReactElement => {
  // Only RNMapbox consumes sourceID. The remaining portable style values
  // use MapLibre's style format, whose declarations require mutable arrays.
  const { paint: paintProps, layout: layoutProps, ...wrapperProps } = props;
  const sourceID =
    "sourceID" in wrapperProps ? wrapperProps.sourceID : undefined;
  if ("sourceID" in wrapperProps) {
    delete wrapperProps.sourceID;
  }
  const rawFilter = "filter" in props ? props.filter : undefined;
  const filter = omitUndefinedFields(rawFilter);
  const paint = nativeStyleFields(paintProps);
  const layout = nativeStyleFields(layoutProps);
  const legacyStyle =
    "style" in props ? nativeStyleFields(props.style) : undefined;
  // Both guards see this snapshot. A later getter read must not reach the wrapper.
  useLayerOptions({ ...props, layout }, "maplibre-native");
  const styleFields = { paint, layout, filter, style: legacyStyle };
  assertMaplibreLayerStyle(styleFields);
  const source = "source" in props ? (props.source ?? sourceID) : sourceID;
  const layer = {
    ...wrapperProps,
    source,
    ...styleFields,
    oneMapResetAdoptedStyle: true,
  };
  // Snapshot fields are readonly; the wrapper props expect mutable style arrays.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Portable style snapshots use the same runtime props with mutable copies.
  return <MaplibreLayer {...(layer as ComponentProps<typeof MaplibreLayer>)} />;
};

/**
 * Copies a style object with undefined fields removed at every depth.
 *
 * @param style - Paint, layout, or legacy style object from the caller.
 * @returns A converter-safe copy, or `undefined` when the caller omitted the object.
 */
const nativeStyleFields = <Style extends object>(
  style?: Style
): Style | undefined => {
  if (!style) {
    return undefined;
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Copy the caller’s own style fields, with undefined members omitted.
  return omitUndefinedFields(style) as Style;
};
