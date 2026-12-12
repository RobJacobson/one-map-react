import { isRecord } from "../adapters/shared/index.js";
import type { NativeBackend } from "../contracts/index.js";
import { useStableOptions } from "./use-stable-options.js";

/**
 * Enforces stable creation inputs and layout support for a native wrapper.
 *
 * @param props - Layer props from this render.
 * @param backend - Backend drawing the layer.
 * @throws When a creation option changes or a layout field is unsupported.
 */
export const useLayerOptions = (
  props: LayerOptions,
  backend: NativeBackend
): void => {
  const name = `Layer "${props.id ?? props.type}"`;
  const options: Partial<
    Record<"id" | "type" | "source-layer" | "source" | "sourceID", string>
  > = {
    id: props.id,
    type: props.type,
  };
  if ("source-layer" in props) {
    options["source-layer"] = props["source-layer"];
  }
  if (props.source !== undefined) {
    options.source = props.source;
  }
  if (props.sourceID !== undefined) {
    options.sourceID = props.sourceID;
  }
  useStableOptions(name, options);

  if (props.type !== "symbol" || !isRecord(props.layout)) {
    return;
  }
  const { layout } = props;

  for (const key of WRAPPER_UNSUPPORTED_SYMBOL_LAYOUT[backend]) {
    if (key in layout && layout[key] !== undefined) {
      throw new Error(
        `${key} is not available on ${backend}. The pinned native wrapper ` +
          "style map has no entry for it."
      );
    }
  }
};

interface LayerOptions {
  readonly id?: string;
  readonly type: string;
  readonly source?: string;
  readonly sourceID?: string;
  readonly "source-layer"?: string;
  readonly layout?: object;
}

// The pinned wrapper style maps lack these keys. The MapLibre SDK style
// validator owns overlap checks for both JSX layers and style documents.
const WRAPPER_UNSUPPORTED_SYMBOL_LAYOUT = {
  "mapbox-native": [
    "icon-overlap",
    "text-overlap",
    "text-variable-anchor-offset",
  ],
  "maplibre-native": ["text-variable-anchor-offset"],
} as const satisfies Record<NativeBackend, ReadonlyArray<string>>;
