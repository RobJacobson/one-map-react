import {
  BackgroundLayer,
  CircleLayer,
  FillExtrusionLayer,
  FillLayer,
  HeatmapLayer,
  HillshadeLayer,
  LineLayer,
  RasterLayer,
  SymbolLayer,
} from "@rnmapbox/maps";
import { useState } from "react";
import type { Component, ComponentProps, ReactElement } from "react";

import type { LayerProps } from "../../contracts/index.js";
import { useLayerOptions } from "../../facade/index.js";
import { omitUndefinedFields, toNativeLayerStyleKey } from "../shared/index.js";

/**
 * Renders a style-spec layer through RNMapbox.
 *
 * @param props - Layer type, style, and any source passed by its parent.
 * @returns The matching RNMapbox layer.
 * @throws When a creation option changes or a symbol layout key is unsupported.
 */
export const MapboxNativeLayer = (props: LayerProps): ReactElement => {
  const { paint, layout: rawLayout, ...layerProps } = props;
  // Keep explicit undefined keys until layout has overridden paint.
  const layout = { ...rawLayout };
  const style = toRnmapboxLayerStyle({ ...paint, ...layout });
  const layer = { ...layerProps, layout };
  useLayerOptions(layer, "mapbox-native");

  const NativeLayer = nativeLayers[props.type];
  const key = useLayerPlacementKey(layer.beforeId);
  return (
    <NativeLayer key={key} {...rnmapboxLayerFields(layer)} style={style} />
  );
};

/** RNMapbox needs a fresh default insertion when an explicit anchor is removed. */
const useLayerPlacementKey = (beforeId: string | undefined): number => {
  const anchored = beforeId !== undefined;
  const [previous, setPrevious] = useState({ anchored, key: 0 });
  if (previous.anchored === anchored) {
    return previous.key;
  }
  const key = anchored ? previous.key : previous.key + 1;
  setPrevious({ anchored, key });
  return key;
};

type RnmapboxLayerProps = Partial<ReturnType<typeof rnmapboxLayerFields>> & {
  id: string;
  style?: object;
};

// The adapter always supplies a style. Individual RNMapbox layers may allow it to be omitted.
type RnmapboxLayer = new (
  props: RnmapboxLayerProps & { style: object }
) => Component<RnmapboxLayerProps>;

const nativeLayers: Record<LayerProps["type"], RnmapboxLayer> = {
  hillshade: HillshadeLayer,
  background: BackgroundLayer,
  fill: FillLayer,
  line: LineLayer,
  circle: CircleLayer,
  symbol: SymbolLayer,
  raster: RasterLayer,
  heatmap: HeatmapLayer,
  "fill-extrusion": FillExtrusionLayer,
};

/** Snapshots the merged style with the field names RNMapbox expects. */
type LayerStyle = NonNullable<LayerProps["paint"] | LayerProps["layout"]>;

const toRnmapboxLayerStyle = (style: LayerStyle) => {
  const entries: Array<[string, ReturnType<typeof omitUndefinedFields>]> = [];
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined) {
      continue;
    }
    entries.push([toNativeLayerStyleKey(key), omitUndefinedFields(value)]);
  }
  return Object.fromEntries(entries);
};

/** Portable layer fields every RNMapbox layer converter reads. */
interface PortableLayerFields {
  readonly id: string;
  readonly sourceID?: string;
  readonly source?: string;
  readonly beforeId?: string;
  readonly minzoom?: number;
  readonly maxzoom?: number;
  readonly filter?: ReadonlyArray<unknown>;
  readonly "source-layer"?: string;
}

/**
 * Copies the wrapper-level fields every RNMapbox layer component shares.
 *
 * @param props - Portable layer props from the current render.
 * @returns id, injected source id, zoom range, insertion point, filter, and
 * source-layer in RNMapbox field names.
 */
const rnmapboxLayerFields = (props: PortableLayerFields) => ({
  id: props.id,
  sourceID: props.sourceID ?? props.source,
  minZoomLevel: props.minzoom,
  maxZoomLevel: props.maxzoom,
  belowLayerID: props.beforeId,
  // Snapshot the intact filter. RNMapbox forwards it for renderer validation.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The copied filter expression is validated by RNMapbox’s renderer.
  filter: omitUndefinedFields(props.filter) as ComponentProps<
    typeof LineLayer
  >["filter"],
  sourceLayerID: props["source-layer"],
});
