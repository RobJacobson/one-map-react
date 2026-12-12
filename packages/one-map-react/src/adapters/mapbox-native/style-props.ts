import type { MapView } from "@rnmapbox/maps";
import type { ComponentProps } from "react";

import type { MapStyle } from "../../contracts/index.js";

type RnmapboxStyleProps = Readonly<
  Pick<ComponentProps<typeof MapView>, "styleURL" | "styleJSON">
>;

/**
 * Converts a shared `mapStyle` into RNMapbox `styleURL` or serialized
 * `styleJSON`.
 *
 * @param mapStyle - Style URL or document.
 * @returns One defined style field, explicitly clearing the alternative.
 */
export const toRnmapboxStyleProps = (
  mapStyle: MapStyle
): RnmapboxStyleProps => {
  if (typeof mapStyle === "string") {
    return { styleURL: mapStyle, styleJSON: undefined };
  }

  return { styleURL: undefined, styleJSON: JSON.stringify(mapStyle) };
};
