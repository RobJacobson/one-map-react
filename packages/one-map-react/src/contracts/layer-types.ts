import type {
  ExpressionSpecification,
  LayerSpecification,
} from "@maplibre/maplibre-gl-style-spec";

/** Style-spec filter expression selecting the features a layer draws. */
export type FilterExpression = ReadonlyArray<unknown>;

/** Layer families supported by both selected native entries. */
export type LayerType =
  | "background"
  | "fill"
  | "line"
  | "circle"
  | "symbol"
  | "raster"
  | "heatmap"
  | "fill-extrusion"
  | "hillshade";

type Specification<Type extends LayerType> = Extract<
  LayerSpecification,
  { type: Type }
>;

// Keep expression operators so unsupported constant values fail type checking.
type ReadonlyValue<Value> = Value extends ExpressionSpecification
  ? readonly [ExpressionSpecification[0], ...Array<unknown>]
  : Value extends object
    ? { readonly [Key in keyof Value]: ReadonlyValue<Value[Key]> }
    : Value;

type LayerStyle<
  Type extends LayerType,
  Kind extends "paint" | "layout",
> = ReadonlyValue<NonNullable<Specification<Type>[Kind]>>;

/** Paint properties for a background layer. */
export type BackgroundPaint = LayerStyle<"background", "paint">;
/** Layout properties for a background layer. */
export type BackgroundLayout = LayerStyle<"background", "layout">;
/** Paint properties for a fill layer. */
export type FillPaint = LayerStyle<"fill", "paint">;
/** Layout properties for a fill layer. */
export type FillLayout = LayerStyle<"fill", "layout">;
/** Paint properties for a line layer. */
export type LinePaint = LayerStyle<"line", "paint">;
/** Layout properties for a line layer. */
export type LineLayout = LayerStyle<"line", "layout">;
/** Paint properties for a circle layer. */
export type CirclePaint = LayerStyle<"circle", "paint">;
/** Layout properties for a circle layer. */
export type CircleLayout = LayerStyle<"circle", "layout">;
/** Paint properties for a symbol layer. */
export type SymbolPaint = LayerStyle<"symbol", "paint">;
/** Layout properties for a symbol layer. */
export type SymbolLayout = LayerStyle<"symbol", "layout">;
/** Paint properties for a raster layer. */
export type RasterPaint = LayerStyle<"raster", "paint">;
/** Layout properties for a raster layer. */
export type RasterLayout = LayerStyle<"raster", "layout">;
/** Paint properties for a heatmap layer. */
export type HeatmapPaint = LayerStyle<"heatmap", "paint">;
/** Layout properties for a heatmap layer. */
export type HeatmapLayout = LayerStyle<"heatmap", "layout">;
/** Paint properties for a fill-extrusion layer. */
export type FillExtrusionPaint = LayerStyle<"fill-extrusion", "paint">;
/** Layout properties for a fill-extrusion layer. */
export type FillExtrusionLayout = LayerStyle<"fill-extrusion", "layout">;
/** Paint properties for a hillshade layer. */
export type HillshadePaint = LayerStyle<"hillshade", "paint">;

interface LayerBaseProps {
  /** Layer ID. Changing it requires a new React key. */
  readonly id: string;
  /** Places this layer directly below the named layer. */
  readonly beforeId?: string;
  readonly minzoom?: number;
  readonly maxzoom?: number;
  /** Explicit source ID or the ID injected by a parent Source. */
  readonly source?: string;
  /** Source ID injected by RNMapbox. */
  readonly sourceID?: string;
}

type LayerFor<Type extends LayerType> = LayerBaseProps & {
  readonly type: Type;
  readonly paint?: LayerStyle<Type, "paint">;
  readonly layout?: LayerStyle<Type, "layout">;
} & (Type extends "background"
    ? object
    : {
        /** Names the layer within a vector tile source. */
        readonly "source-layer"?: string;
        readonly filter?: FilterExpression;
      });

/** Props for a background layer. */
export type BackgroundLayerProps = LayerFor<"background">;
/** Props for a fill layer. */
export type FillLayerProps = LayerFor<"fill">;
/** Props for a line layer. */
export type LineLayerProps = LayerFor<"line">;
/** Props for a circle layer. */
export type CircleLayerProps = LayerFor<"circle">;
/** Props for a symbol layer. */
export type SymbolLayerProps = LayerFor<"symbol">;
/** Props for a raster layer. */
export type RasterLayerProps = LayerFor<"raster">;
/** Props for a heatmap layer. */
export type HeatmapLayerProps = LayerFor<"heatmap">;
/** Props for a fill-extrusion layer. */
export type FillExtrusionLayerProps = LayerFor<"fill-extrusion">;
/** Props for a hillshade layer. */
export type HillshadeLayerProps = LayerFor<"hillshade">;

/** Family-specific style properties from the pinned style specification. */
export type LayerProps = {
  [Type in LayerType]: LayerFor<Type>;
}[LayerType];
